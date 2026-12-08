import { SubscriptionsService } from "./subscriptions.service";
import { PaymentsService } from "../payments/payments.service";

describe("platform subscription safeguards", () => {
  it("rejects non-Owner purchases before creating a charge", async () => {
    const db = { platformCharge: { create: jest.fn() } };
    await expect(new SubscriptionsService(db as any).payment({ roles: ["Accountant"] } as any, "MONTHLY")).rejects.toThrow("Only the gym Owner");
    expect(db.platformCharge.create).not.toHaveBeenCalled();
  });
  it("does not let an extension bypass manual suspension", async () => {
    const tx = { tenant: { findUnique: jest.fn().mockResolvedValue({ status: "SUSPENDED" }), update: jest.fn() } };
    const db = { $transaction: (fn: any) => fn(tx) };
    await expect(new SubscriptionsService(db as any).extend({} as any, "t1", 7, "support")).rejects.toThrow("Reactivate");
    expect(tx.tenant.update).not.toHaveBeenCalled();
  });
  it("grants purchased time only once when a payment callback repeats", async () => {
    const charge = { id: "c1", tenantId: "t1", status: "PENDING", razorpayPaymentId: null, amountMinor: 200000, currency: "INR", subscriptionMonths: 1, subscriptionPlanCode: "MONTHLY", createdByPlatformAdminId: null };
    const tx = {
      $queryRaw: jest.fn(),
      platformCharge: { findUnique: jest.fn(() => Promise.resolve({ ...charge })), update: jest.fn(({ data }) => { Object.assign(charge, data); return Promise.resolve({ ...charge }); }) },
      tenant: { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: "t1", trialEndsAt: null, subscriptionPaidUntil: null }), update: jest.fn() },
      platformAuditEvent: { create: jest.fn() },
    };
    const service = new PaymentsService({ $transaction: (fn: any) => fn(tx) } as any, {} as any, {} as any);
    await (service as any).capture("platform", "o1", "p1", 200000, "INR");
    await (service as any).capture("platform", "o1", "p1", 200000, "INR");
    expect(tx.tenant.update).toHaveBeenCalledTimes(1);
  });
});
