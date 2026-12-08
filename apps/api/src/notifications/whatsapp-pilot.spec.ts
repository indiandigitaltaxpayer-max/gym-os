import { createHmac } from "node:crypto";
import { PILOT_TENANT_ID, requirePilotRecipient, sendPilotTemplate, verifyWebhookBody } from "./whatsapp-pilot";
import { REMINDER_TEMPLATES, reminderParameters } from "./whatsapp-reminder-templates";

describe("WhatsApp demo pilot", () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;
  beforeEach(() => {
    process.env.WHATSAPP_PILOT_ENABLED = "true";
    process.env.WHATSAPP_GRAPH_API_VERSION = "v25.0";
    process.env.WHATSAPP_ACCESS_TOKEN = "secret-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234";
    process.env.WHATSAPP_BUSINESS_ACCOUNT_ID = "5678";
    process.env.WHATSAPP_TEST_RECIPIENTS = "919876543210";
    process.env.WHATSAPP_APP_SECRET = "app-secret";
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ messages: [{ id: "wamid.test" }] }) });
  });
  afterEach(() => { process.env = { ...originalEnv }; global.fetch = originalFetch; });

  it("rejects other tenants and unlisted recipients before contacting Meta", async () => {
    expect(() => requirePilotRecipient("tenant_pulse_demo", "919876543210")).toThrow("isolated demo gym");
    await expect(sendPilotTemplate(PILOT_TENANT_ID, "919000001001", "1234", "5678")).rejects.toThrow("allowed Meta test recipient");
    expect(global.fetch).not.toHaveBeenCalled();
  });
  it("fails closed when disabled or the sender changed", async () => {
    await expect(sendPilotTemplate(PILOT_TENANT_ID, "919876543210", "9999", "5678")).rejects.toThrow("sender changed");
    process.env.WHATSAPP_PILOT_ENABLED = "false";
    await expect(sendPilotTemplate(PILOT_TENANT_ID, "919876543210", "1234", "5678")).rejects.toThrow("Configure");
    expect(global.fetch).not.toHaveBeenCalled();
  });
  it("sends hello_world to Meta and records acceptance without claiming delivery", async () => {
    await expect(sendPilotTemplate(PILOT_TENANT_ID, "+919876543210", "1234", "5678")).resolves.toEqual({ provider: "meta-whatsapp", providerMessageId: "wamid.test", delivered: false });
    expect(global.fetch).toHaveBeenCalledWith("https://graph.facebook.com/v25.0/1234/messages", expect.objectContaining({
      headers: expect.objectContaining({ Authorization: "Bearer secret-token" }),
      body: JSON.stringify({ messaging_product: "whatsapp", to: "919876543210", type: "template", template: { name: "hello_world", language: { code: "en_US" } } }),
    }));
  });
  it("does not persist arbitrary provider errors or tokens", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: { code: 190, message: "secret-token" } }) });
    await expect(sendPilotTemplate(PILOT_TENANT_ID, "919876543210", "1234", "5678")).rejects.toMatchObject({ code: "WHATSAPP_190", message: expect.not.stringContaining("secret-token") });
  });
  it("handles uncertain network outcomes without automatic retries", async () => {
    (global.fetch as jest.Mock).mockRejectedValue(new Error("network"));
    await expect(sendPilotTemplate(PILOT_TENANT_ID, "919876543210", "1234", "5678")).rejects.toMatchObject({ code: "WHATSAPP_NETWORK_ERROR" });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
  it("validates the signature against the exact raw request bytes", () => {
    const raw = Buffer.from('{"object":"whatsapp_business_account"}');
    const signature = `sha256=${createHmac("sha256", "app-secret").update(raw).digest("hex")}`;
    expect(() => verifyWebhookBody(raw, signature)).not.toThrow();
    expect(() => verifyWebhookBody(Buffer.from("{}"), signature)).toThrow("Invalid webhook signature");
    expect(() => verifyWebhookBody(raw, undefined)).toThrow("Invalid webhook signature");
  });

  it.each(["membership-renewal", "payment-due"] as const)("sends approved %s parameters in the defined order", async key => {
    const definition = REMINDER_TEMPLATES[key];
    (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: true, json: async () => ({ data: [{ name: definition.name, language: definition.language, status: "APPROVED", components: [{ type: "BODY", text: definition.body }] }] }) });
    await sendPilotTemplate(PILOT_TENANT_ID, "919876543210", "1234", "5678", { key, parameters: [...definition.examples] });
    const request = (global.fetch as jest.Mock).mock.calls[1][1];
    expect(JSON.parse(request.body).template).toEqual({ name: definition.name, language: { code: "en_US" }, components: [{ type: "body", parameters: definition.examples.map(text => ({ type: "text", text })) }] });
  });

  it.each(["PENDING", "REJECTED", "PAUSED"])("blocks %s templates before sending", async status => {
    const definition = REMINDER_TEMPLATES["membership-renewal"];
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ data: [{ name: definition.name, language: definition.language, status, components: [{ type: "BODY", text: definition.body }] }] }) });
    await expect(sendPilotTemplate(PILOT_TENANT_ID, "919876543210", "1234", "5678", { key: "membership-renewal", parameters: [...definition.examples] })).rejects.toThrow("must be approved");
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("blocks approved content that differs from the preview", async () => {
    const definition = REMINDER_TEMPLATES["membership-renewal"];
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ data: [{ name: definition.name, language: definition.language, status: "APPROVED", components: [{ type: "BODY", text: "different" }] }] }) });
    await expect(sendPilotTemplate(PILOT_TENANT_ID, "919876543210", "1234", "5678", { key: "membership-renewal", parameters: [...definition.examples] })).rejects.toThrow("must be approved");
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("maps invoice amounts and due dates without swapping fields", () => {
    expect(reminderParameters("payment-due", { name: "Asha", invoiceNumber: "INV-1", gym: "Demo", amount: "INR 100", date: "7 Dec 2026" })).toEqual(["Asha", "INV-1", "Demo", "INR 100", "7 Dec 2026"]);
    expect(() => reminderParameters("payment-due", { name: "Asha" })).toThrow("Invalid WhatsApp template value");
  });
});
