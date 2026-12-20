import { MembershipStatus } from "@gym/database";
import { MemberMobileService } from "./member-mobile.service";

const authorization = "Bearer " + "a".repeat(64);

describe("MemberMobileService home", () => {
  it("prefers the usable plan to a frozen plan and calculates dues for the signed-in member", async () => {
    const now = Date.now();
    const latest = {
      status: MembershipStatus.FROZEN, startsAt: new Date(now - 60_000),
      endsAt: new Date(now + 120_000), plan: { name: "Frozen plan" },
    };
    const current = { ...latest, status: MembershipStatus.ACTIVE, endsAt: new Date(now + 60_000), plan: { name: "Current plan" } };
    const prisma = {
      memberMobileSession: { findFirst: jest.fn().mockResolvedValue({
        account: { member: {
          id: "member", tenantId: "gym",
          tenant: { currency: "INR", timezone: "Asia/Kolkata", accessOverrideUntil: new Date(now + 60_000) },
        } },
      }) },
      membership: { findFirst: jest.fn(({ where }) => typeof where.status === "object" ? current : latest) },
      invoice: { aggregate: jest.fn().mockResolvedValue({ _sum: { totalMinor: 6000, paidMinor: 2000 } }) },
    };

    await expect(new MemberMobileService(prisma as never).home(authorization)).resolves.toMatchObject({
      membership: { planName: "Current plan", status: MembershipStatus.ACTIVE },
      gymPassAvailable: true,
      outstandingMinor: 4000,
    });
    expect(prisma.invoice.aggregate).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tenantId: "gym", memberId: "member" }),
    }));
  });
});
