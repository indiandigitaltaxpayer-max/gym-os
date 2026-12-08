import { NotificationsService } from "./notifications.service";
import { PILOT_TENANT_ID } from "./whatsapp-pilot";
import type { AuthPrincipal } from "../auth/auth.types";

describe("Scheduled demo WhatsApp reminders", () => {
  const originalEnv = { ...process.env };
  beforeEach(() => Object.assign(process.env, { WHATSAPP_PILOT_ENABLED: "true", WHATSAPP_DEMO_REMINDERS_ENABLED: "true", WHATSAPP_GRAPH_API_VERSION: "v25.0", WHATSAPP_ACCESS_TOKEN: "test", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_BUSINESS_ACCOUNT_ID: "456", WHATSAPP_TEST_RECIPIENTS: "919876543210" }));
  afterEach(() => { process.env = { ...originalEnv }; });

  it.each([
    [PILOT_TENANT_ID, "9876543210", "true", "WhatsAppReminder"],
    [PILOT_TENANT_ID, "9000001001", "true", "Membership"],
    [PILOT_TENANT_ID, "9876543210", "false", "Membership"],
    ["tenant_pulse_demo", "9876543210", "true", "Membership"],
  ])("routes tenant %s and phone %s with enabled=%s correctly", async (tenantId, phone, enabled, expectedType) => {
    process.env.WHATSAPP_DEMO_REMINDERS_ENABLED = enabled;
    const create = jest.fn().mockImplementation(async ({ data }) => ({ id: "e1", ...data }));
    const prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ name: "Demo", timezone: "Asia/Kolkata", currency: "INR" }) },
      notificationPolicy: { upsert: jest.fn(), findUnique: jest.fn().mockResolvedValue({ renewalEnabled: true, renewalReminderDays: [0], paymentEnabled: false, leadFollowUpEnabled: false }) },
      notificationTemplate: { upsert: jest.fn(), findMany: jest.fn().mockResolvedValue([{ id: "t1", key: "membership-renewal", kind: "MEMBERSHIP_RENEWAL", channel: "WHATSAPP", body: "Hi {{name}}" }]) },
      membership: { findMany: jest.fn().mockResolvedValue([{ id: "m1", endsAt: new Date(), member: { firstName: "Asha", lastName: "Demo", phone, homeBranchId: "b1" }, plan: { name: "Monthly" } }]) },
      notificationEvent: { create }, auditEvent: { create: jest.fn() },
    };
    const principal = { tenantId, userId: "u1" } as AuthPrincipal;
    await new NotificationsService(prisma as never).runScheduler(principal);
    expect(create).toHaveBeenCalledTimes(1);
    const data = create.mock.calls[0][0].data;
    expect(data.subjectType).toBe(expectedType);
    if (expectedType === "WhatsAppReminder") {
      expect(data.recipientAddress).toBe("919876543210");
      expect(data.maxAttempts).toBe(1);
      expect(data.payload.reminder.parameters.slice(0, 3)).toEqual(["Asha", "Monthly", "Demo"]);
      expect(data.renderedBody).toContain("your Monthly membership at Demo expires");
    } else expect(data.payload.reminder).toBeUndefined();
  });
});
