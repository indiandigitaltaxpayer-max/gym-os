import { Injectable, UnauthorizedException } from "@nestjs/common";
import { Prisma, TenantStatus } from "@gym/database";
import { hash, verify } from "argon2";
import { PrismaService } from "../common/prisma.service";
import { subscriptionAccess } from "../subscriptions/subscription-policy";
import type { MemberActivationDto, MemberLoginDto } from "./member-mobile.dto";
import { mobileTokenHash, mobileTokenPattern, newMobileToken } from "./member-mobile.tokens";

const minute = 60_000;
const maxAttempts = 8;
const availableMember = {
  archivedAt: null,
  tenant: { status: { in: [TenantStatus.ACTIVE, TenantStatus.TRIAL] } },
} satisfies Prisma.MemberWhereInput;
const memberSelect = {
  firstName: true,
  lastName: true,
  memberNumber: true,
  homeBranch: { select: { name: true } },
  tenant: { select: {
    slug: true, name: true, brandName: true, brandColor: true,
    trialEndsAt: true, subscriptionPaidUntil: true, accessOverrideUntil: true,
  } },
} satisfies Prisma.MemberSelect;
type MobileMember = Prisma.MemberGetPayload<{ select: typeof memberSelect }>;

function profile(member: MobileMember) {
  return {
    firstName: member.firstName,
    lastName: member.lastName,
    memberNumber: member.memberNumber,
    branchName: member.homeBranch.name,
    gym: { slug: member.tenant.slug, name: member.tenant.brandName?.trim() || member.tenant.name, color: member.tenant.brandColor },
  };
}

function sessionTokens(now: Date) {
  const accessToken = newMobileToken();
  const refreshToken = newMobileToken();
  return {
    accessToken, refreshToken,
    data: {
      accessHash: mobileTokenHash(accessToken), accessEndsAt: new Date(now.getTime() + 15 * minute),
      refreshHash: mobileTokenHash(refreshToken), refreshEndsAt: new Date(now.getTime() + 7 * 24 * 60 * minute),
    },
  };
}

@Injectable()
export class MemberMobileService {
  constructor(private readonly prisma: PrismaService) {}

  async activate(input: MemberActivationDto) {
    const now = new Date();
    const activationHash = mobileTokenHash(input.activationCode);
    const account = await this.prisma.memberMobileAccount.findFirst({
      where: { activationHash, activationEndsAt: { gt: now }, member: availableMember },
      include: { member: { select: memberSelect } },
    });
    if (!account || subscriptionAccess(account.member.tenant) === "PAYMENT_REQUIRED") {
      throw new UnauthorizedException("This activation code is invalid or has expired");
    }
    const passwordHash = await hash(input.password);
    const session = sessionTokens(new Date());
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.memberMobileAccount.updateMany({
        where: { memberId: account.memberId, activationHash, activationEndsAt: { gt: new Date() }, member: availableMember },
        data: { passwordHash, activationHash: null, activationEndsAt: null, loginWindowEndsAt: null, loginAttempts: 0 },
      });
      if (!count) throw new UnauthorizedException("This activation code is invalid or has expired");
      await tx.memberMobileSession.deleteMany({ where: { memberId: account.memberId } });
      await tx.memberMobileSession.create({ data: { ...session.data, memberId: account.memberId } });
    });
    return { member: profile(account.member), accessToken: session.accessToken, refreshToken: session.refreshToken };
  }

  async login(input: MemberLoginDto) {
    const invalid = () => new UnauthorizedException("Could not sign in with those member details");
    const workspace = input.workspace.trim().toLowerCase();
    const memberNumber = input.memberNumber.trim();
    const account = await this.prisma.memberMobileAccount.findFirst({
      where: { member: { ...availableMember, memberNumber, tenant: { ...availableMember.tenant, slug: workspace } } },
      include: { member: { select: memberSelect } },
    });
    if (!account?.passwordHash || subscriptionAccess(account.member.tenant) === "PAYMENT_REQUIRED") throw invalid();
    const now = new Date();
    const identity = { memberId: account.memberId, passwordHash: account.passwordHash };
    // Reserve an attempt before password verification so concurrent requests share one allowance.
    const reset = await this.prisma.memberMobileAccount.updateMany({
      where: { ...identity, OR: [{ loginWindowEndsAt: null }, { loginWindowEndsAt: { lte: now } }] },
      data: { loginWindowEndsAt: new Date(now.getTime() + 15 * minute), loginAttempts: 1 },
    });
    if (!reset.count) {
      const attempt = await this.prisma.memberMobileAccount.updateMany({
        where: { ...identity, loginWindowEndsAt: { gt: now }, loginAttempts: { lt: maxAttempts } },
        data: { loginAttempts: { increment: 1 } },
      });
      if (!attempt.count) throw invalid();
    }
    if (!(await verify(account.passwordHash, input.password))) throw invalid();

    const session = sessionTokens(now);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.memberMobileAccount.updateMany({
        where: { ...identity, member: availableMember },
        data: { loginWindowEndsAt: null, loginAttempts: 0 },
      });
      if (!count) throw invalid();
      await tx.memberMobileSession.deleteMany({ where: { memberId: account.memberId, refreshEndsAt: { lte: now } } });
      await tx.memberMobileSession.create({ data: { ...session.data, memberId: account.memberId } });
    });
    return { member: profile(account.member), accessToken: session.accessToken, refreshToken: session.refreshToken };
  }

  async refresh(refreshToken: string) {
    const now = new Date();
    const where = { refreshHash: mobileTokenHash(refreshToken), refreshEndsAt: { gt: now }, account: { member: availableMember } };
    const existing = await this.prisma.memberMobileSession.findFirst({
      where, include: { account: { select: { member: { select: memberSelect } } } },
    });
    if (!existing || subscriptionAccess(existing.account.member.tenant) === "PAYMENT_REQUIRED") {
      throw new UnauthorizedException("Member session expired");
    }
    const session = sessionTokens(now);
    const { count } = await this.prisma.memberMobileSession.updateMany({ where, data: session.data });
    if (!count) throw new UnauthorizedException("Member session expired");
    return { member: profile(existing.account.member), accessToken: session.accessToken, refreshToken: session.refreshToken };
  }

  async me(authorization?: string) {
    const token = /^Bearer ([0-9a-f]{64})$/i.exec(authorization ?? "")?.[1];
    if (!token || !mobileTokenPattern.test(token)) throw new UnauthorizedException("Member sign-in required");
    const session = await this.prisma.memberMobileSession.findFirst({
      where: { accessHash: mobileTokenHash(token), accessEndsAt: { gt: new Date() }, account: { member: availableMember } },
      include: { account: { select: { member: { select: memberSelect } } } },
    });
    if (!session || subscriptionAccess(session.account.member.tenant) === "PAYMENT_REQUIRED") {
      throw new UnauthorizedException("Member session expired");
    }
    return profile(session.account.member);
  }

  async logout(refreshToken: string) {
    await this.prisma.memberMobileSession.deleteMany({ where: { refreshHash: mobileTokenHash(refreshToken) } });
  }
}
