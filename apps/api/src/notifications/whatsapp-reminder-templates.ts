export const REMINDER_TEMPLATES = {
  "membership-renewal": {
    name: "gymos_membership_expiry_v1", language: "en_US", category: "UTILITY",
    body: "Hi {{1}}, your {{2}} membership at {{3}} expires on {{4}}. This is a reminder about your current membership.",
    keys: ["name", "plan", "gym", "date"],
    examples: ["Asha", "Monthly", "Gym Growth OS Demo Gym", "14 December 2026"],
  },
  "payment-due": {
    name: "gymos_payment_due_v1", language: "en_US", category: "UTILITY",
    body: "Hi {{1}}, your outstanding balance for invoice {{2}} at {{3}} is {{4}}, due on {{5}}. Please contact the gym if you have already paid.",
    keys: ["name", "invoiceNumber", "gym", "amount", "date"],
    examples: ["Asha", "DEMO-INV-1001", "Gym Growth OS Demo Gym", "INR 499.00", "7 December 2026"],
  },
} as const;
export type ReminderKey = keyof typeof REMINDER_TEMPLATES;
export function isReminderKey(value: string): value is ReminderKey { return Object.hasOwn(REMINDER_TEMPLATES, value); }
export function reminderPreview(key: ReminderKey, parameters: string[]) {
  return REMINDER_TEMPLATES[key].body.replace(/{{(\d+)}}/g, (_, index) => parameters[Number(index) - 1] ?? "");
}
export function reminderParameters(key: ReminderKey, values: Record<string, string>) {
  return REMINDER_TEMPLATES[key].keys.map(name => {
    const value = values[name]?.trim();
    if (!value || value.length > 200 || /[\r\n\t]/.test(value)) throw new Error(`Invalid WhatsApp template value: ${name}`);
    return value;
  });
}
