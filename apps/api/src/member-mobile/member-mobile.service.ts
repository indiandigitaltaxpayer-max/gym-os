import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { InvoiceStatus, MembershipStatus, Prisma, TenantStatus } from "@gym/database";
import { hash, verify } from "argon2";
import { toDataURL } from "qrcode";
import { PrismaService } from "../common/prisma.service";
import { subscriptionAccess } from "../subscriptions/subscription-policy";
import type { MemberActivationDto, MemberLoginDto } from "./member-mobile.dto";
import { gymPassLifetimeMs, gymPassPrefix, mobileTokenHash, mobileTokenPattern, newMobileToken } from "./member-mobile.tokens";

const minute = 60_000;
const maxAttempts = 8;
const availableMember = {
  archivedAt: null,
  tenant: { status: { in: [TenantStatus.ACTIVE, TenantStatus.TRIAL] } },
} satisfies Prisma.MemberWhereInput;
const memberSelect = {
  id: true,
  tenantId: true,
  firstName: true,
  lastName: true,
  memberNumber: true,
  homeBranch: { select: { name: true } },
  tenant: { select: {
    slug: true, name: true, brandName: true, brandColor: true, currency: true, timezone: true,
    trialEndsAt: true, subscriptionPaidUntil: true, accessOverrideUntil: true,
  } },
} satisfies Prisma.MemberSelect;
type MobileMember = Prisma.MemberGetPayload<{ select: typeof memberSelect }>;
const membershipDetails = { startsAt: true, endsAt: true, status: true, plan: { select: { name: true } } } satisfies Prisma.MembershipSelect;
const currentMembershipStatus = [MembershipStatus.ACTIVE, MembershipStatus.PENDING];
const visitPageSize = 20;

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
    const session = await this.requireSession(authorization);
    return profile(session.account.member);
  }

  async signedInMember(authorization?: string) {
    const { account: { member } } = await this.requireSession(authorization);
    return member;
  }

  async home(authorization?: string) {
    const { account: { member } } = await this.requireSession(authorization);
    const now = new Date();
    const scope = { tenantId: member.tenantId, memberId: member.id };
    const [current, frozen, latest, balance] = await Promise.all([
      this.prisma.membership.findFirst({
        where: this.admissionMembership(scope, now), select: membershipDetails, orderBy: [{ endsAt: "desc" }, { id: "desc" }],
      }),
      this.prisma.membership.findFirst({
        where: { ...scope, status: MembershipStatus.FROZEN, startsAt: { lte: now } },
        select: membershipDetails, orderBy: [{ endsAt: "desc" }, { id: "desc" }],
      }),
      this.prisma.membership.findFirst({
        where: scope, select: membershipDetails, orderBy: [{ endsAt: "desc" }, { id: "desc" }],
      }),
      this.prisma.invoice.aggregate({
        where: { ...scope, status: { in: [InvoiceStatus.OPEN, InvoiceStatus.PARTIALLY_PAID] } },
        _sum: { totalMinor: true, paidMinor: true },
      }),
    ]);
    const membership = current ?? frozen ?? latest;
    let status = membership?.status;
    if (current) status = MembershipStatus.ACTIVE;
    else if (membership && currentMembershipStatus.some((candidate) => candidate === status)) {
      status = membership.endsAt < now ? MembershipStatus.EXPIRED : MembershipStatus.PENDING;
    }
    return {
      membership: membership && { planName: membership.plan.name, status: status ?? membership.status, endsAt: membership.endsAt },
      gymPassAvailable: Boolean(current),
      outstandingMinor: Math.max(0, (balance._sum.totalMinor ?? 0) - (balance._sum.paidMinor ?? 0)),
      currency: member.tenant.currency,
      timezone: member.tenant.timezone,
    };
  }

  async visits(before: string | undefined, authorization?: string) {
    const { account: { member } } = await this.requireSession(authorization);
    const scope = { tenantId: member.tenantId, memberId: member.id };
    const cursor = before ? await this.prisma.checkIn.findFirst({
      where: { ...scope, id: before }, select: { id: true, checkedInAt: true },
    }) : null;
    if (before && !cursor) throw new BadRequestException("This visit page is no longer available. Refresh Activity.");
    const records = await this.prisma.checkIn.findMany({
      where: { ...scope, ...(cursor ? { OR: [
        { checkedInAt: { lt: cursor.checkedInAt } },
        { checkedInAt: cursor.checkedInAt, id: { lt: cursor.id } },
      ] } : {}) },
      select: { id: true, checkedInAt: true, source: true, branch: { select: { name: true, timezone: true } } },
      orderBy: [{ checkedInAt: "desc" }, { id: "desc" }],
      take: visitPageSize + 1,
    });
    const items = records.slice(0, visitPageSize);
    return { items, nextCursor: records.length > visitPageSize ? items.at(-1)?.id ?? null : null };
  }

  async issueGymPass(authorization?: string) {
    const session = await this.requireSession(authorization);
    const { member } = session.account;
    const membership = await this.prisma.membership.findFirst({
      where: this.admissionMembership({ tenantId: member.tenantId, memberId: member.id }, new Date()),
      select: { endsAt: true }, orderBy: { endsAt: "desc" },
    });
    if (!membership) throw new ForbiddenException("An active membership is needed for a gym pass. Please ask the front desk.");
    const token = newMobileToken();
    const qrDataUrl = await toDataURL(gymPassPrefix + token, { errorCorrectionLevel: "M", margin: 4, scale: 8 });
    const now = new Date();
    const passEndsAt = new Date(Math.min(now.getTime() + gymPassLifetimeMs, membership.endsAt.getTime()));
    if (passEndsAt <= now) throw new ForbiddenException("Your membership has ended. Please ask the front desk.");
    const { count } = await this.prisma.memberMobileSession.updateMany({
      where: { id: session.id, accessHash: session.accessHash, accessEndsAt: { gt: now }, account: { member: availableMember } },
      data: { passHash: mobileTokenHash(token), passEndsAt },
    });
    if (!count) throw new UnauthorizedException("Member session expired");
    return { qrDataUrl, validForMs: Math.max(0, passEndsAt.getTime() - Date.now()) };
  }

  private admissionMembership(scope: { tenantId: string; memberId: string }, now: Date): Prisma.MembershipWhereInput {
    return { ...scope, status: { in: currentMembershipStatus }, startsAt: { lte: now }, endsAt: { gte: now } };
  }

  private async requireSession(authorization?: string) {
    const token = /^Bearer ([0-9a-f]{64})$/i.exec(authorization ?? "")?.[1];
    if (!token || !mobileTokenPattern.test(token)) throw new UnauthorizedException("Member sign-in required");
    const session = await this.prisma.memberMobileSession.findFirst({
      where: { accessHash: mobileTokenHash(token), accessEndsAt: { gt: new Date() }, account: { member: availableMember } },
      include: { account: { select: { member: { select: memberSelect } } } },
    });
    if (!session || subscriptionAccess(session.account.member.tenant) === "PAYMENT_REQUIRED") {
      throw new UnauthorizedException("Member session expired");
    }
    return session;
  }

  async logout(refreshToken: string) {
    await this.prisma.memberMobileSession.deleteMany({ where: { refreshHash: mobileTokenHash(refreshToken) } });
  }
}
