import "reflect-metadata";
import { createHmac, randomBytes } from "node:crypto";
import { encryptCredential, decryptCredential } from "./credential-encryption";
import { GymPaymentConnectionsService } from "./gym-payment-connections.service";
import { RazorpayOAuthClient } from "./razorpay-oauth.client";
import { RazorpayService } from "./razorpay.service";
import { PaymentsService } from "./payments.service";

const owner = { userId: "u1", sessionId: "s1", tenantId: "gym1", roles: ["Owner"], permissions: ["payment.write"], branchIds: ["b1"] } as any;
const originalEnv = { ...process.env };
beforeEach(() => {
  process.env.PAYMENT_CREDENTIALS_KEY = randomBytes(32).toString("base64");
  process.env.RAZORPAY_OAUTH_CLIENT_ID = "client1";
  process.env.RAZORPAY_OAUTH_CLIENT_SECRET = "oauth-secret";
  process.env.RAZORPAY_OAUTH_WEBHOOK_SECRET = "gym-webhook-secret";
  process.env.RAZORPAY_OAUTH_MODE = "test";
  process.env.RAZORPAY_OAUTH_REDIRECT_URI = "http://localhost:4000/v1/payment-settings/razorpay/callback";
  process.env.NODE_ENV = "test";
});
afterEach(() => { process.env = { ...originalEnv }; jest.restoreAllMocks(); });

describe("gym payment credentials", () => {
  it("encrypts tokens and rejects ciphertext moved to another gym", () => {
    const encrypted = encryptCredential("private-token", "gym1:c1:test");
    expect(encrypted).not.toContain("private-token");
    expect(decryptCredential(encrypted, "gym1:c1:test")).toBe("private-token");
    expect(() => decryptCredential(encrypted, "gym2:c1:test")).toThrow();
  });
  it("does not offer authorization until setup is complete", () => {
    process.env.RAZORPAY_OAUTH_CLIENT_SECRET = "";
    expect(new RazorpayOAuthClient().ready()).toBe(false);
    expect(() => new RazorpayOAuthClient().config()).toThrow("awaiting platform setup");
  });
  it("rejects an insecure live redirect", () => {
    process.env.RAZORPAY_OAUTH_MODE = "live";
    expect(() => new RazorpayOAuthClient().config()).toThrow("secure payment callback");
  });
  it("requires the gym Owner for settings and authorization", async () => {
    const service = new GymPaymentConnectionsService({} as any, {} as any);
    await expect(service.status({ ...owner, roles: ["Manager"] })).rejects.toThrow("Only a gym Owner");
    await expect(service.authorize({ ...owner, roles: ["Accountant"] })).rejects.toThrow("Only a gym Owner");
  });
  it("binds one-time OAuth state to the initiating gym, user, session and client", async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 0 });
    const exchange = jest.fn();
    const service = new GymPaymentConnectionsService({ gymRazorpayOAuthState: { updateMany } } as any, { config: () => ({ clientId: "client1", mode: "test" }), exchange } as any);
    await expect(service.callback(owner, "replayed-state", "code")).rejects.toThrow("expired or already used");
    expect(exchange).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: "gym1", userId: "u1", sessionId: "s1", clientId: "client1", mode: "test", usedAt: null }) }));
  });
  it("never exposes stored tokens in readiness responses", async () => {
    const findFirst = jest.fn().mockResolvedValue({ merchantId: "acc_1", clientId: "client1", status: "CONNECTED", mode: "test", refreshExpiresAt: new Date(Date.now() + 60000) });
    const service = new GymPaymentConnectionsService({ gymRazorpayConnection: { findFirst } } as any, { ready: () => true } as any);
    const status = await service.status(owner);
    expect(findFirst.mock.calls[0][0].select.accessTokenEncrypted).toBeUndefined();
    expect(status.connection).not.toHaveProperty("clientId");
    expect(status.status).toBe("CONNECTED");
  });
  it("does not fall back to platform credentials for a disconnected gym", async () => {
    const service = new GymPaymentConnectionsService({ $transaction: (fn: any) => fn({ gymRazorpayConnection: { findFirst: async () => null } }) } as any, { config: () => ({ mode: "test" }) } as any);
    await expect(service.credentials("gym2")).rejects.toThrow("connect or reconnect");
  });
  it("uses the OAuth client secret for member checkout signatures", () => {
    const signature = createHmac("sha256", "oauth-secret").update("order_1|pay_1").digest("hex");
    process.env.RAZORPAY_KEY_ID = "platform-key"; process.env.RAZORPAY_KEY_SECRET = "platform-secret";
    const provider = new RazorpayService();
    expect(provider.verifyCheckout("order_1", "pay_1", signature, "oauth-secret")).toBe(true);
    expect(provider.verifyCheckout("order_1", "pay_1", signature)).toBe(false);
  });
});

describe("gym and platform payment isolation", () => {
  const payment = { id: "pay_1", order_id: "order_1", status: "captured", amount: 10000, currency: "INR" };
  function signed(payload: unknown, secret = "gym-webhook-secret") { const raw = Buffer.from(JSON.stringify(payload)); return { raw, sig: createHmac("sha256", secret).update(raw).digest("hex") }; }
  it("routes member verification to its bound connection", async () => {
    const db = { memberPaymentLink: { findUnique: jest.fn().mockResolvedValue({ tenantId: "gym1", connectionId: "c1", razorpayOrderId: "order_1" }) } };
    const platform = { payment: jest.fn(), verifyCheckout: jest.fn().mockReturnValue(true) };
    const gyms = { credentials: jest.fn().mockResolvedValue({ connectionId: "c1", checkoutSecret: "oauth-secret" }), request: jest.fn().mockResolvedValue(payment) };
    const service = new PaymentsService(db as any, platform as any, gyms as any);
    const capture = jest.spyOn(service as any, "capture").mockResolvedValue({});
    await service.verify("token", { razorpayOrderId: "order_1", razorpayPaymentId: "pay_1", razorpaySignature: "signature" });
    expect(gyms.credentials).toHaveBeenCalledWith("gym1", "c1");
    expect(platform.payment).not.toHaveBeenCalled();
    expect(platform.verifyCheckout).toHaveBeenCalledWith("order_1", "pay_1", "signature", "oauth-secret");
    expect(capture).toHaveBeenCalledWith("member", "order_1", "pay_1", 10000, "INR", undefined);
  });
  it("reuses the existing order when a member opens a second link for the same balance", async () => {
    const invoice = { status: "OPEN", totalMinor: 10000, paidMinor: 0, invoiceNumber: "INV1", member: { firstName: "Demo", lastName: "Member" } };
    const link = { id: "link2", tenantId: "gym1", invoiceId: "inv1", connectionId: "c1", amountMinor: 10000, currency: "INR",
      expiresAt: new Date(Date.now() + 60000), status: "PENDING", razorpayOrderId: null, invoice,
      tenant: { name: "Gym", status: "ACTIVE" }, connection: { status: "CONNECTED", mode: "test", clientId: "client1" } };
    const findFirst = jest.fn().mockResolvedValue({ razorpayOrderId: "order_1" });
    const tx = { $queryRaw: jest.fn(), memberPaymentLink: { findUniqueOrThrow: async () => link, findFirst, update: jest.fn() } };
    const db = { memberPaymentLink: { findUnique: async () => link }, $transaction: (fn: (client: typeof tx) => unknown) => fn(tx) };
    const gyms = { credentials: async () => ({ keyId: "test-key" }), request: jest.fn() };
    const service = new PaymentsService(db as any, {} as any, gyms as any);
    await expect(service.checkout("second-link")).resolves.toMatchObject({ orderId: "order_1", amountMinor: 10000 });
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      tenantId: "gym1", invoiceId: "inv1", connectionId: "c1", amountMinor: 10000, currency: "INR",
    }) }));
    expect(gyms.request).not.toHaveBeenCalled();
    expect(tx.memberPaymentLink.update).not.toHaveBeenCalled();
  });
  it("verifies a reused order only for the same invoice and connection", async () => {
    const scopedLink = { tenantId: "gym1", invoiceId: "inv1", connectionId: "c1", currency: "INR", amountMinor: 10000 };
    const findUnique = jest.fn()
      .mockResolvedValueOnce({ ...scopedLink, razorpayOrderId: null })
      .mockResolvedValueOnce({ ...scopedLink, razorpayOrderId: "order_1" })
      .mockResolvedValueOnce({ ...scopedLink, razorpayOrderId: null })
      .mockResolvedValueOnce({ ...scopedLink, invoiceId: "another-invoice", razorpayOrderId: "order_1" });
    const provider = { verifyCheckout: jest.fn().mockReturnValue(true) };
    const gyms = { credentials: async () => ({ checkoutSecret: "oauth-secret" }), request: jest.fn().mockResolvedValue(payment) };
    const service = new PaymentsService({ memberPaymentLink: { findUnique } } as any, provider as any, gyms as any);
    const capture = jest.spyOn(service as any, "capture").mockResolvedValue({});
    const dto = { razorpayOrderId: "order_1", razorpayPaymentId: "pay_1", razorpaySignature: "signature" };
    await expect(service.verify("same-invoice", dto)).resolves.toEqual({ verified: true });
    await expect(service.verify("different-invoice", dto)).rejects.toThrow("Payment order does not match this link");
    expect(capture).toHaveBeenCalledTimes(1);
    expect(gyms.request).toHaveBeenCalledTimes(1);
  });
  it("refuses legacy member verification through platform credentials", async () => {
    const db = { memberPaymentLink: { findUnique: async () => ({ razorpayOrderId: "order_1", connectionId: null }) } };
    const platform = { payment: jest.fn() };
    const service = new PaymentsService(db as any, platform as any, {} as any);
    await expect(service.verify("token", { razorpayOrderId: "order_1", razorpayPaymentId: "pay_1", razorpaySignature: "sig" })).rejects.toThrow("Legacy gym payment link");
    expect(platform.payment).not.toHaveBeenCalled();
  });
  it("rejects a webhook for another gym's merchant account", async () => {
    const event = signed({ account_id: "acc_other", event: "payment.captured", payload: { payment: { entity: payment } } });
    const db = { memberPaymentLink: { findUnique: async () => ({ connection: { merchantId: "acc_gym1", mode: "test", clientId: "client1" } }) } };
    const service = new PaymentsService(db as any, new RazorpayService(), {} as any);
    const capture = jest.spyOn(service as any, "capture").mockResolvedValue({});
    await expect(service.gymWebhook(event.raw, event.sig)).rejects.toThrow("does not match");
    expect(capture).not.toHaveBeenCalled();
  });
  it("rejects a platform signature on the gym webhook endpoint", async () => {
    const event = signed({}, "platform-secret");
    const service = new PaymentsService({} as any, new RazorpayService(), {} as any);
    await expect(service.gymWebhook(event.raw, event.sig)).rejects.toThrow("Invalid gym payment webhook");
  });
  it("ignores unrelated merchant orders and does not create invoices", async () => {
    const event = signed({ account_id: "acc_gym1", event: "payment.captured", payload: { payment: { entity: payment } } });
    const service = new PaymentsService({ memberPaymentLink: { findUnique: async () => null } } as any, new RazorpayService(), {} as any);
    await expect(service.gymWebhook(event.raw, event.sig)).resolves.toEqual({ accepted: true });
  });
});
