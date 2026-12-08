import { randomBytes, createHash } from "node:crypto";
import { WhatsAppConnectionsService } from "./whatsapp-connections.service";
import { WhatsAppOnboardingClient, whatsAppPlatformReadiness } from "./whatsapp-onboarding.client";
import { decryptWhatsAppCredential, encryptWhatsAppCredential } from "./whatsapp-credential-encryption";
import { WhatsAppSettingsController } from "./whatsapp-settings.controller";
import type { AuthPrincipal } from "../auth/auth.types";

const user = { tenantId: "gym1", userId: "u1", sessionId: "s1", roles: ["Owner"] } as AuthPrincipal;
const originalEnv = { ...process.env };
beforeEach(() => Object.assign(process.env, { WHATSAPP_CUSTOMER_ONBOARDING_ENABLED: "true", WHATSAPP_APP_ID: "111", WHATSAPP_APP_SECRET: "secret", WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID: "222", WHATSAPP_GRAPH_API_VERSION: "v27.0", WHATSAPP_CREDENTIALS_KEY: randomBytes(32).toString("base64"), WHATSAPP_WEBHOOK_VERIFY_TOKEN: "verify", WEB_ORIGIN: "https://gym.example.test", WHATSAPP_PLATFORM_WEBHOOK_URL: "https://api.example.test/v1/webhooks/whatsapp" }));
afterEach(() => { process.env = { ...originalEnv }; jest.restoreAllMocks(); });

describe("gym-owned WhatsApp settings", () => {
  function connectionFixture() {
    const tx = {
      $queryRaw: jest.fn(),
      tenant: { findUniqueOrThrow: jest.fn().mockResolvedValue({ whatsappConnectionRevision: 1 }), update: jest.fn() },
      gymWhatsAppConnection: { findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([{ id: "old" }]), updateMany: jest.fn().mockResolvedValue({ count: 1 }), create: jest.fn() },
      notificationEvent: { updateMany: jest.fn() }, gymWhatsAppSignupState: { updateMany: jest.fn() }, auditEvent: { create: jest.fn() },
    };
    const db = { $transaction: (fn: (value: typeof tx) => unknown) => fn(tx), gymWhatsAppSignupState: { findUnique: jest.fn().mockResolvedValue({ revision: 1 }), updateMany: jest.fn().mockResolvedValue({ count: 1 }) }, gymWhatsAppConnection: { findFirst: jest.fn().mockResolvedValue(null) } };
    const meta = { config: () => ({ appId: "111", configId: "222" }), exchange: jest.fn().mockResolvedValue({ token: "new-business-token", expiresAt: null }), phone: jest.fn().mockResolvedValue({ display_phone_number: "Test number", verified_name: "Gym" }) };
    return { tx, db, meta, service: new WhatsAppConnectionsService(db as never, meta as never) };
  }

  it("stores an authorized connection with encrypted credentials and safe audit metadata", async () => {
    const { service, tx } = connectionFixture();
    await service.complete(user, { state: "state", code: "secret-code", wabaId: "123", phoneNumberId: "456" });
    const row = tx.gymWhatsAppConnection.create.mock.calls[0][0].data;
    expect(row).toMatchObject({ tenantId: "gym1", wabaId: "123", phoneNumberId: "456", status: "AUTHORIZED" });
    expect(decryptWhatsAppCredential(row.accessTokenEncrypted, `gym1:${row.id}:111:456`)).toBe("new-business-token");
    expect(JSON.stringify(tx.auditEvent.create.mock.calls)).not.toMatch(/new-business-token|secret-code|accessTokenEncrypted/);
    expect(tx.gymWhatsAppConnection.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "DISCONNECTED", accessTokenEncrypted: null }) }));
  });
  it("rejects connecting an account already assigned to another gym", async () => {
    const { service, tx } = connectionFixture();
    tx.gymWhatsAppConnection.findFirst.mockResolvedValue({ id: "other-gym" } as never);
    await expect(service.complete(user, { state: "state", code: "code", wabaId: "123", phoneNumberId: "456" })).rejects.toThrow("already connected to another gym");
    expect(tx.gymWhatsAppConnection.create).not.toHaveBeenCalled();
  });
  it("disconnects locally even if platform onboarding is unavailable and erases credentials", async () => {
    const { service, tx } = connectionFixture();
    process.env.WHATSAPP_CUSTOMER_ONBOARDING_ENABLED = "false";
    await service.disconnect(user);
    expect(tx.gymWhatsAppConnection.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: "gym1" }), data: expect.objectContaining({ accessTokenEncrypted: null, status: "DISCONNECTED" }) }));
    expect(tx.gymWhatsAppSignupState.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: "gym1", usedAt: null } }));
    expect(tx.tenant.update).toHaveBeenCalledWith({ where: { id: "gym1" }, data: { whatsappConnectionRevision: { increment: 1 } } });
    expect(tx.notificationEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: "gym1", whatsappConnectionId: { in: ["old"] } }), data: expect.objectContaining({ status: "CANCELLED" }) }));
  });
  it("registers only the current gym's authorized sender and never stores the PIN", async () => {
    const { service, tx } = connectionFixture();
    jest.spyOn(service, "credentials").mockResolvedValue({ connectionId: "c1", tenantId: "gym1", wabaId: "123", phoneNumberId: "456", status: "AUTHORIZED", token: "token" });
    const subscribe = jest.fn(); const register = jest.fn();
    Object.assign((service as unknown as { meta: unknown }).meta as object, { subscribe, register });
    await service.activate(user, "123456");
    expect(subscribe).toHaveBeenCalledWith("token", "123");
    expect(register).toHaveBeenCalledWith("token", "456", "123456");
    expect(JSON.stringify([tx.gymWhatsAppConnection.create.mock.calls, tx.gymWhatsAppConnection.updateMany.mock.calls, tx.auditEvent.create.mock.calls])).not.toContain("123456");
    expect(tx.gymWhatsAppConnection.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "c1", tenantId: "gym1", status: "AUTHORIZED" }, data: expect.objectContaining({ status: "CONNECTED" }) }));
  });
  it("encrypts credentials with a tenant, connection, app and sender binding", () => {
    const ciphertext = encryptWhatsAppCredential("private-token", "gym1:c1:111:123");
    expect(ciphertext).not.toContain("private-token");
    expect(decryptWhatsAppCredential(ciphertext, "gym1:c1:111:123")).toBe("private-token");
    for (const binding of ["gym2:c1:111:123", "gym1:c2:111:123", "gym1:c1:999:123", "gym1:c1:111:456"]) expect(() => decryptWhatsAppCredential(ciphertext, binding)).toThrow();
  });
  it("keeps onboarding disabled until secure hosting and platform activation are configured", () => {
    expect(whatsAppPlatformReadiness().ready).toBe(true);
    process.env.WEB_ORIGIN = "http://localhost:3000";
    process.env.WHATSAPP_CUSTOMER_ONBOARDING_ENABLED = "false";
    expect(whatsAppPlatformReadiness()).toMatchObject({ ready: false, missing: expect.arrayContaining(["Secure application hosting", "Platform onboarding activation"]) });
    expect(() => new WhatsAppOnboardingClient().config()).toThrow("awaiting platform setup");
  });
  it("rejects non-Owners before reading or changing settings", async () => {
    const service = new WhatsAppConnectionsService({} as never, {} as never);
    const manager = { ...user, roles: ["Manager"] };
    await expect(service.status(manager)).rejects.toThrow("Only a gym Owner");
    await expect(service.begin(manager)).rejects.toThrow("Only a gym Owner");
    await expect(service.disconnect(manager)).rejects.toThrow("Only a gym Owner");
  });
  it("selects only public connection fields for owner/admin readiness", async () => {
    const findFirst = jest.fn().mockResolvedValue({ id: "c1", appId: "111", status: "CONNECTED" });
    const service = new WhatsAppConnectionsService({ gymWhatsAppConnection: { findFirst } } as never, {} as never);
    const result = await service.status(user);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: "gym1" } }));
    expect(findFirst.mock.calls[0][0].select.accessTokenEncrypted).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain("accessToken");
  });
  it("stores hashed signup state bound to owner, session, app and tenant revision", async () => {
    const create = jest.fn();
    const service = new WhatsAppConnectionsService({ tenant: { findUniqueOrThrow: async () => ({ whatsappConnectionRevision: 3 }) }, gymWhatsAppSignupState: { create } } as never, new WhatsAppOnboardingClient());
    const result = await service.begin(user);
    const data = create.mock.calls[0][0].data;
    expect(data).toMatchObject({ tenantId: "gym1", userId: "u1", sessionId: "s1", appId: "111", configId: "222", revision: 3 });
    expect(data.stateHash).toBe(createHash("sha256").update(result.state).digest("hex"));
    expect(JSON.stringify(data)).not.toContain(result.state);
  });
  it("does not exchange a code when state belongs to another session, tenant or has been replayed", async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 0 });
    const exchange = jest.fn();
    const service = new WhatsAppConnectionsService({ gymWhatsAppSignupState: { findUnique: async () => ({ revision: 0 }), updateMany } } as never, { config: () => ({ appId: "111", configId: "222" }), exchange } as never);
    await expect(service.complete(user, { state: "state", code: "code", wabaId: "123", phoneNumberId: "456" })).rejects.toThrow("expired or was already used");
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: "gym1", userId: "u1", sessionId: "s1", appId: "111", configId: "222", usedAt: null }) }));
    expect(exchange).not.toHaveBeenCalled();
  });
  it("never falls back to the platform test token for a disconnected gym", async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = "platform-test-token";
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new WhatsAppConnectionsService({ gymWhatsAppConnection: { findFirst } } as never, {} as never);
    await expect(service.credentials("gym2", "c1")).rejects.toThrow("its own WhatsApp account");
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: "gym2", id: "c1", status: { in: ["CONNECTED"] } } }));
  });
  it("rejects setting changes initiated from an unrelated origin", () => {
    const begin = jest.fn();
    const controller = new WhatsAppSettingsController({ begin } as never);
    expect(() => controller.begin(user, { header: () => "https://evil.example.test" } as never)).toThrow("from the application");
    expect(begin).not.toHaveBeenCalled();
  });
  it("validates selected phone ownership server-side rather than trusting browser asset IDs", async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{ id: "999", display_phone_number: "fake" }] }) });
    try { await expect(new WhatsAppOnboardingClient().phone("token", "123", "456")).rejects.toThrow("does not belong"); }
    finally { global.fetch = originalFetch; }
  });
  it("cannot complete an authorization after a disconnect changed the tenant revision", async () => {
    const tx = { $queryRaw: jest.fn(), tenant: { findUniqueOrThrow: async () => ({ whatsappConnectionRevision: 2 }) } };
    const service = new WhatsAppConnectionsService({ gymWhatsAppSignupState: { findUnique: async () => ({ revision: 1 }), updateMany: async () => ({ count: 1 }) }, $transaction: (fn: (value: unknown) => unknown) => fn(tx) } as never, { config: () => ({ appId: "111", configId: "222" }), exchange: async () => ({ token: "new-token", expiresAt: null }), phone: async () => ({ display_phone_number: "123" }) } as never);
    await expect(service.complete(user, { state: "state", code: "code", wabaId: "123", phoneNumberId: "456" })).rejects.toThrow("settings changed during signup");
  });
});
