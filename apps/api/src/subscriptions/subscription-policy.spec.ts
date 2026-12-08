import { addMonths, subscriptionAccess, SUBSCRIPTION_PLANS } from "./subscription-policy";

describe("platform subscription policy", () => {
  const now = new Date("2026-11-22T12:00:00Z");
  const expired = { trialEndsAt: now, subscriptionPaidUntil: null, accessOverrideUntil: null };
  it("ends access exactly at expiry", () => {
    expect(subscriptionAccess(expired, now)).toBe("PAYMENT_REQUIRED");
    expect(subscriptionAccess({ ...expired, trialEndsAt: new Date(now.getTime() + 1) }, now)).toBe("TRIAL");
  });
  it("honors a dated admin exception without changing the purchased period", () => {
    expect(subscriptionAccess({ ...expired, accessOverrideUntil: new Date(now.getTime() + 1) }, now)).toBe("ADMIN_EXTENSION");
    expect(subscriptionAccess({ ...expired, accessOverrideUntil: now }, now)).toBe("PAYMENT_REQUIRED");
  });
  it("clamps calendar months including leap years", () => {
    expect(addMonths(new Date("2028-01-31T12:00:00Z"), 1).toISOString()).toBe("2028-02-29T12:00:00.000Z");
    expect(addMonths(new Date("2028-02-29T12:00:00Z"), 12).toISOString()).toBe("2029-02-28T12:00:00.000Z");
  });
  it("uses the approved GST-exclusive prices in paise", () => {
    expect(SUBSCRIPTION_PLANS.map(p => [p.months, p.subtotalMinor])).toEqual([[1, 200000], [3, 550000], [6, 1050000], [12, 2000000]]);
  });
});
