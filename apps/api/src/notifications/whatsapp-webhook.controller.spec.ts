import { createHmac } from "node:crypto";
import { NotificationStatus } from "@gym/database";
import { WhatsAppWebhookController } from "./whatsapp-webhook.controller";
import { PILOT_TENANT_ID } from "./whatsapp-pilot";

describe("WhatsApp delivery webhook", () => {
  const env = { ...process.env };
  beforeEach(() => Object.assign(process.env, { WHATSAPP_PILOT_ENABLED: "true", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_BUSINESS_ACCOUNT_ID: "456", WHATSAPP_APP_SECRET: "secret", WHATSAPP_WEBHOOK_VERIFY_TOKEN: "verify-me" }));
  afterEach(() => { process.env = { ...env }; });

  it("returns the verification challenge only for the configured token", () => {
    const controller = new WhatsAppWebhookController({} as never);
    const response = { type: jest.fn().mockReturnThis(), send: jest.fn() };
    controller.verify("subscribe", "verify-me", "12345", response as never);
    expect(response.send).toHaveBeenCalledWith("12345");
    expect(() => controller.verify("subscribe", "wrong", "12345", response as never)).toThrow();
  });

  it("scopes updates to the demo, sender, recipient and message and never regresses delivered status", async () => {
    let state: NotificationStatus = NotificationStatus.SENT;
    const updateMany = jest.fn().mockImplementation(({ where, data }) => {
      if (Array.isArray(where.status?.in) ? where.status.in.includes(state) : state === where.status) state = data.status;
      return Promise.resolve({ count: 1 });
    });
    const controller = new WhatsAppWebhookController({ notificationEvent: { updateMany }, gymWhatsAppConnection: { findFirst: jest.fn().mockResolvedValue(null) } } as never);
    async function receive(status: string, accountId = "456", phoneId = "123") {
      const rawBody = Buffer.from(JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: accountId, changes: [{ field: "messages", value: { metadata: { phone_number_id: phoneId }, statuses: [{ id: "wamid.test", recipient_id: "919876543210", status }] } }] }] }));
      return controller.receive({ rawBody } as never, `sha256=${createHmac("sha256", "secret").update(rawBody).digest("hex")}`);
    }
    await receive("delivered", "wrong"); await receive("delivered", "456", "wrong");
    expect(updateMany).not.toHaveBeenCalled();
    await receive("delivered"); await receive("failed"); await receive("delivered");
    expect(state).toBe(NotificationStatus.DELIVERED);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: PILOT_TENANT_ID, providerMessageId: "wamid.test", recipientAddress: "919876543210", provider: "meta-whatsapp" }) }));
  });

  it("routes gym callbacks using stored account and sender ownership, independently of the demo", async () => {
    process.env.WHATSAPP_APP_ID = "777";
    process.env.WHATSAPP_PILOT_ENABLED = "false";
    const row = { id: "c2", tenantId: "gym2", appId: "777", status: "CONNECTED" };
    const findFirst = jest.fn().mockResolvedValue(row);
    const updateMany = jest.fn();
    const controller = new WhatsAppWebhookController({ gymWhatsAppConnection: { findFirst }, notificationEvent: { updateMany } } as never);
    const rawBody = Buffer.from(JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "456", tenantId: "attacker", changes: [{ field: "messages", value: { metadata: { phone_number_id: "123" }, statuses: [{ id: "wamid.gym", recipient_id: "919876543210", status: "delivered" }] } }] }] }));
    const signature = `sha256=${createHmac("sha256", "secret").update(rawBody).digest("hex")}`;
    await controller.receive({ rawBody } as never, signature);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { wabaId: "456", phoneNumberId: "123" } }));
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: "gym2", whatsappConnectionId: "c2", providerMessageId: "wamid.gym" }) }));
    updateMany.mockClear(); findFirst.mockResolvedValue({ ...row, status: "DISCONNECTED" });
    await controller.receive({ rawBody } as never, signature);
    expect(updateMany).not.toHaveBeenCalled();
    findFirst.mockResolvedValue({ ...row, appId: "other-app" });
    await controller.receive({ rawBody } as never, signature);
    expect(updateMany).not.toHaveBeenCalled();
  });
});
