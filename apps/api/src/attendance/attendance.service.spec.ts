import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { CheckInSource, MemberStatus, MembershipStatus } from "@gym/database";
import { createHash } from "node:crypto";
import type { AuthPrincipal } from "../auth/auth.types";
import { gymPassPrefix, mobileTokenHash } from "../member-mobile/member-mobile.tokens";
import { AttendanceService } from "./attendance.service";

const principal: AuthPrincipal = {
  userId: "u1", tenantId: "t1", sessionId: "s1", email: "desk@example.com", name: "Desk",
  roles: ["Front desk"], permissions: ["attendance.read", "checkin.create"], branchIds: ["b1"],
};

function prismaForAdmission(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  const tx = {
    member: { findFirst: jest.fn().mockResolvedValue({
      id: "m1", archivedAt: null, status: MemberStatus.ACTIVE,
      memberships: [{ id: "ms1", status: MembershipStatus.ACTIVE, startsAt: new Date(now - 60_000), endsAt: new Date(now + 60_000), plan: { name: "Annual" } }],
    }) },
    checkIn: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(({ data }) => ({ id: "ci1", ...data })),
    },
    auditEvent: { create: jest.fn() },
    memberMobileSession: { findFirst: jest.fn().mockResolvedValue(null) },
    ...overrides,
  };
  return {
    memberQrCredential: { findFirst: jest.fn().mockResolvedValue(null) },
    branch: { findFirst: jest.fn().mockResolvedValue({ id: "b1", name: "Central", timezone: "Asia/Kolkata" }) },
    membership: { updateMany: jest.fn() }, member: { updateMany: jest.fn() },
    $transaction: jest.fn().mockImplementation((value) => typeof value === "function" ? value(tx) : Promise.all(value)),
    tx,
  };
}

describe("AttendanceService", () => {
  it("rejects a branch outside front-desk scope before admission", async () => {
    const prisma = prismaForAdmission();
    const service = new AttendanceService(prisma as never);
    await expect(service.checkInManual(principal, { memberId: "m1", branchId: "b2" })).rejects.toThrow(ForbiddenException);
    expect(prisma.branch.findFirst).not.toHaveBeenCalled();
  });

  it("records membership, staff user, source, and audit for an eligible member", async () => {
    const prisma = prismaForAdmission();
    const service = new AttendanceService(prisma as never);
    const result = await service.checkInManual(principal, { memberId: "m1", branchId: "b1" });
    expect(result).toMatchObject({ id: "ci1", membershipId: "ms1", checkedInByUserId: "u1", source: CheckInSource.FRONT_DESK });
    expect(prisma.tx.auditEvent.create).toHaveBeenCalled();
  });

  it("refuses a second visit inside the two-hour cooldown", async () => {
    const prisma = prismaForAdmission();
    prisma.tx.checkIn.findFirst.mockResolvedValue({ id: "existing", checkedInAt: new Date() });
    const service = new AttendanceService(prisma as never);
    await expect(service.checkInManual(principal, { memberId: "m1", branchId: "b1" })).rejects.toThrow(ConflictException);
    expect(prisma.tx.checkIn.create).not.toHaveBeenCalled();
  });

  it("returns a clear refusal for frozen membership", async () => {
    const prisma = prismaForAdmission();
    prisma.tx.member.findFirst.mockResolvedValue({
      id: "m1", archivedAt: null, status: MemberStatus.FROZEN,
      memberships: [{ id: "ms1", status: MembershipStatus.FROZEN, startsAt: new Date("2026-01-01"), endsAt: new Date("2027-01-01") }],
    });
    const service = new AttendanceService(prisma as never);
    await expect(service.checkInManual(principal, { memberId: "m1", branchId: "b1" })).rejects.toThrow(new BadRequestException("Membership is frozen"));
  });

  it("rejects a revoked QR before admission", async () => {
    const prisma = prismaForAdmission();
    const service = new AttendanceService(prisma as never);
    await expect(service.checkInQr(principal, { branchId: "b1", token: "pulse:credential:secret" })).rejects.toThrow(new BadRequestException("QR credential is invalid or revoked"));
  });

  it("continues to admit the existing printed QR format", async () => {
    const prisma = prismaForAdmission();
    prisma.memberQrCredential.findFirst.mockResolvedValue({
      id: "credential", memberId: "m1", tokenHash: createHash("sha256").update("secret").digest("hex"),
    });
    const service = new AttendanceService(prisma as never);
    await expect(service.checkInQr(principal, { branchId: "b1", token: "pulse:credential:secret" }))
      .resolves.toMatchObject({ qrCredentialId: "credential", source: CheckInSource.QR });
  });

  it("validates the mobile pass in the tenant and records a QR visit", async () => {
    const prisma = prismaForAdmission();
    prisma.tx.memberMobileSession.findFirst.mockResolvedValue({ memberId: "m1" });
    const secret = "a".repeat(64);
    const service = new AttendanceService(prisma as never);
    await expect(service.checkInQr(principal, { branchId: "b1", token: gymPassPrefix + secret }))
      .resolves.toMatchObject({ memberId: "m1", source: CheckInSource.QR });
    expect(prisma.tx.memberMobileSession.findFirst).toHaveBeenCalledWith({ where: {
      passHash: mobileTokenHash(secret), passEndsAt: { gt: expect.any(Date) }, refreshEndsAt: { gt: expect.any(Date) },
      account: { member: { tenantId: principal.tenantId, archivedAt: null } },
    }, select: { memberId: true } });
    expect(prisma.memberQrCredential.findFirst).not.toHaveBeenCalled();
  });

  it("declines an unavailable rotating pass without creating a visit", async () => {
    const prisma = prismaForAdmission();
    const service = new AttendanceService(prisma as never);
    await expect(service.checkInQr(principal, { branchId: "b1", token: gymPassPrefix + "b".repeat(64) }))
      .rejects.toThrow("Gym pass expired or is unavailable");
    expect(prisma.tx.checkIn.create).not.toHaveBeenCalled();
  });

  it("still checks eligibility when a mobile pass is available", async () => {
    const prisma = prismaForAdmission();
    prisma.tx.memberMobileSession.findFirst.mockResolvedValue({ memberId: "m1" });
    prisma.tx.member.findFirst.mockResolvedValue({ id: "m1", archivedAt: null, status: MemberStatus.FROZEN, memberships: [{ status: MembershipStatus.FROZEN }] });
    const service = new AttendanceService(prisma as never);
    await expect(service.checkInQr(principal, { branchId: "b1", token: gymPassPrefix + "a".repeat(64) }))
      .rejects.toThrow("Membership is frozen");
    expect(prisma.tx.checkIn.create).not.toHaveBeenCalled();
  });
});
