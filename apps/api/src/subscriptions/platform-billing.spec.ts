import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { SavePlatformBillingDto } from "./platform-billing.dto";
import { SubscriptionsService } from "./subscriptions.service";
import { PlatformBillingSettingsController } from "./subscriptions.controller";
import { IS_PLATFORM_ROUTE } from "../platform/platform-route.decorator";

const plans = ["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"].map(code => ({ code, name: code, subtotalMinor: 200000, isActive: true }));
const dto = () => ({ revision: 1, taxRateBps: 1800, plans: plans.map(p => ({ ...p })) });

describe("editable platform billing", () => {
  it("requires platform authentication on every settings endpoint", () => {
    expect(Reflect.getMetadata(IS_PLATFORM_ROUTE, PlatformBillingSettingsController)).toBe(true);
  });
  it("validates nested prices, GST limits, and blank plan names", async () => {
    const invalid = dto(); invalid.taxRateBps = 10001; invalid.plans[0].subtotalMinor = -1; invalid.plans[1].name = "   ";
    const errors = await validate(plainToInstance(SavePlatformBillingDto, invalid));
    expect(errors.map(error => error.property)).toEqual(expect.arrayContaining(["taxRateBps", "plans"]));
    expect(await validate(plainToInstance(SavePlatformBillingDto, dto()))).toHaveLength(0);
  });
  it("rejects duplicate catalogue entries and all-disabled catalogues", async () => {
    const service = new SubscriptionsService({} as any);
    const duplicate = dto(); duplicate.plans[3].code = "MONTHLY";
    await expect(service.saveBillingSettings({} as any, duplicate)).rejects.toThrow("exactly once");
    const disabled = dto(); disabled.plans.forEach(p => p.isActive = false);
    await expect(service.saveBillingSettings({} as any, disabled)).rejects.toThrow("at least one");
  });
  it("rejects a stale Admin save before updating plans", async () => {
    const tx = { $queryRaw: jest.fn(), platformBillingSettings: { findUniqueOrThrow: async () => ({ revision: 2 }) }, platformSubscriptionPlan: { update: jest.fn() } };
    const service = new SubscriptionsService({ $transaction: (fn: any) => fn(tx) } as any);
    await expect(service.saveBillingSettings({} as any, dto())).rejects.toThrow("Settings changed");
    expect(tx.platformSubscriptionPlan.update).not.toHaveBeenCalled();
  });
  it("records before/after settings and the Admin in the same transaction", async () => {
    const tx = { $queryRaw: jest.fn(), platformBillingSettings: { findUniqueOrThrow: async () => ({ revision: 1, taxRateBps: null }), update: jest.fn().mockResolvedValue({ revision: 2, taxRateBps: 1800 }) }, platformSubscriptionPlan: { findMany: async () => plans, update: jest.fn() }, platformAuditEvent: { create: jest.fn() } };
    const service = new SubscriptionsService({ $transaction: (fn: any) => fn(tx) } as any);
    const saved = await service.saveBillingSettings({ platformAdminId: "admin1" } as any, dto());
    expect(saved.revision).toBe(2);
    expect(tx.platformAuditEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({ platformAdminId: "admin1", entityType: "PlatformBillingSettings", metadata: expect.objectContaining({ before: expect.objectContaining({ taxRateBps: null }), after: expect.objectContaining({ taxRateBps: 1800 }) }) }) });
  });
  it("snapshots database prices and GST into a purchase", async () => {
    const tx = { $queryRaw: jest.fn(), platformBillingSettings: { findUniqueOrThrow: async () => ({ revision: 3, taxRateBps: 1800 }) }, platformSubscriptionPlan: { findUnique: async () => ({ ...plans[0], name: "New monthly", months: 1, subtotalMinor: 250000 }) }, platformCharge: { create: jest.fn().mockResolvedValue({ id: "charge1" }) }, auditEvent: { create: jest.fn() } };
    const service = new SubscriptionsService({ $transaction: (fn: any) => fn(tx) } as any);
    const owner = { roles: ["Owner"], tenantId: "gym1", userId: "owner1" } as any;
    await expect(service.payment(owner, "MONTHLY", 2)).rejects.toThrow("prices or GST changed");
    await service.payment(owner, "MONTHLY", 3);
    expect(tx.platformCharge.create).toHaveBeenCalledWith({ data: expect.objectContaining({ subtotalMinor: 250000, taxRateBps: 1800, taxMinor: 45000, amountMinor: 295000, subscriptionMonths: 1 }) });
  });
});
