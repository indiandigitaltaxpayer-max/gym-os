export const SUBSCRIPTION_PLANS = [
  { code: "MONTHLY", months: 1, subtotalMinor: 200000 },
  { code: "QUARTERLY", months: 3, subtotalMinor: 550000 },
  { code: "HALF_YEARLY", months: 6, subtotalMinor: 1050000 },
  { code: "YEARLY", months: 12, subtotalMinor: 2000000 },
];

// Exclusive calendar-month expiry, clamped to the last valid day.
export function addMonths(date: Date, months: number) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const end = new Date(result);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  result.setUTCDate(Math.min(day, end.getUTCDate()));
  return result;
}

export function subscriptionAccess(tenant: { trialEndsAt: Date | null; subscriptionPaidUntil: Date | null; accessOverrideUntil: Date | null }, now = new Date()) {
  if (tenant.subscriptionPaidUntil && tenant.subscriptionPaidUntil > now) return "PAID";
  if (tenant.trialEndsAt && tenant.trialEndsAt > now) return "TRIAL";
  if (tenant.accessOverrideUntil && tenant.accessOverrideUntil > now) return "ADMIN_EXTENSION";
  return "PAYMENT_REQUIRED";
}
