import "reflect-metadata";
import { randomBytes } from "node:crypto";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { DirectUpiService, directUpiUri } from "./direct-upi.service";
import { ConfirmDirectUpiDto, SaveDirectUpiDto } from "./direct-upi.dto";
import { BillingService } from "../billing/billing.service";

const staff = { userId: "u1", tenantId: "t1", branchIds: ["b1"], roles: ["Front desk"], permissions: ["payment.write"] } as any;
const tenant = { id: "t1", name: "Test Gym", brandName: null, currency: "INR", status: "ACTIVE", directUpiId: "test-gym@bank", directUpiPayeeName: "Test Gym", directUpiEnabled: true, directUpiRevision: 1 };
const invoice = { id: "i1", tenantId: "t1", invoiceNumber: "TEST-INV-1", totalMinor: 250000, paidMinor: 50000, status: "PARTIALLY_PAID", member: { firstName: "Demo", phone: "9876543210" } };

describe("direct UPI requests", () => {
  it("encodes the receiving gym, exact amount and reference without query injection", () => {
    const uri = directUpiUri({ id: "abcd", upiId: "gym@bank", payeeName: "Gym & Fitness", amountMinor: 12345 }, "INV-1");
    const params = new URL(uri).searchParams;
    expect(params.get("pa")).toBe("gym@bank"); expect(params.get("pn")).toBe("Gym & Fitness");
    expect(params.get("am")).toBe("123.45"); expect(params.get("cu")).toBe("INR"); expect(params.get("tr")).toBe("UPIabcd");
  });
  it("validates VPA syntax and requires bank-credit acknowledgement for confirmation", async () => {
    const settings = plainToInstance(SaveDirectUpiDto, { revision: 0, upiId: "javascript:alert(1)", payeeName: "Gym", enabled: true, accountConfirmed: true });
    expect((await validate(settings)).some(error => error.property === "upiId")).toBe(true);
    const payment = plainToInstance(ConfirmDirectUpiDto, { amountMinor: 10000, reference: "123456789012", idempotencyKey: "test", bankCreditVerified: false });
    expect((await validate(payment)).some(error => error.property === "bankCreditVerified")).toBe(true);
  });
  it("rejects non-Owners changing receiving details", async () => {
    const service = new DirectUpiService({} as any, {} as any);
    await expect(service.saveSettings(staff, {} as any)).rejects.toThrow("Only the gym Owner");
  });
  it("rejects stale account changes before any write", async () => {
    const update = jest.fn();
    const db = { $transaction: (fn: any) => fn({ $queryRaw: jest.fn(), tenant: { findUniqueOrThrow: async () => tenant, update } }) };
    const service = new DirectUpiService(db as any, {} as any);
    await expect(service.saveSettings({ ...staff, roles: ["Owner"] }, { revision: 0, accountConfirmed: true } as any)).rejects.toThrow("settings changed");
    expect(update).not.toHaveBeenCalled();
  });
  it("creates a tokenized link for the outstanding balance with a prefilled WhatsApp message", async () => {
    const create = jest.fn(({ data }) => Promise.resolve(data));
    const scopedInvoice = jest.fn().mockResolvedValue(invoice);
    const tx = { $queryRaw: jest.fn(), tenant: { findUniqueOrThrow: async () => tenant }, invoice: { findFirst: scopedInvoice }, directUpiRequest: { create }, auditEvent: { create: jest.fn() } };
    const service = new DirectUpiService({ $transaction: (fn: any) => fn(tx) } as any, {} as any);
    const result = await service.create(staff, "i1", { expiryDays: 7 });
    expect(result.amountMinor).toBe(200000); expect(result.url).toContain("/upi/");
    expect(result.whatsappUrl).toContain("https://wa.me/919876543210?text=");
    expect(result.message).toContain("screenshot and UPI transaction reference");
    expect(scopedInvoice).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "i1", tenantId: "t1", branchId: { in: ["b1"] } } }));
    const data = create.mock.calls[0][0].data;
    expect(data.tokenHash).not.toBe(result.url.split("/").pop());
    expect(data.settingsRevision).toBe(1);
  });
  it("does not issue links for invoices outside the user's tenant/branch scope", async () => {
    const tx = { $queryRaw: jest.fn(), tenant: { findUniqueOrThrow: async () => tenant }, invoice: { findFirst: async () => null }, directUpiRequest: { create: jest.fn() } };
    const service = new DirectUpiService({ $transaction: (fn: any) => fn(tx) } as any, {} as any);
    await expect(service.create(staff, "another-tenant-invoice", { expiryDays: 7 })).rejects.toThrow("Invoice not found");
    expect(tx.directUpiRequest.create).not.toHaveBeenCalled();
  });
  it.each([
    ["PAID", { invoice: { ...invoice, status: "PAID", paidMinor: 250000 } }],
    ["UNAVAILABLE", { expiresAt: new Date(0) }],
    ["UNAVAILABLE", { tenant: { ...tenant, directUpiRevision: 2 } }],
    ["UNAVAILABLE", { tenant: { ...tenant, directUpiEnabled: false } }],
    ["UNAVAILABLE", { tenant: { ...tenant, status: "SUSPENDED" } }],
    ["UNAVAILABLE", { invoice: { ...invoice, status: "VOID" } }],
    ["BALANCE_CHANGED", { invoice: { ...invoice, paidMinor: 60000 } }],
  ])("hides the UPI payment URI when request status is %s", async (status, overrides) => {
    const request = { id: "r1", tenant, invoice, amountMinor: 200000, upiId: tenant.directUpiId, settingsRevision: 1, expiresAt: new Date(Date.now() + 60000), ...overrides };
    const service = new DirectUpiService({ directUpiRequest: { findUnique: async () => request } } as any, {} as any);
    const result = await service.detail(randomBytes(32).toString("base64url"));
    expect(result.status).toBe(status); expect(result.upiUri).toBeNull();
  });
  it("reading a payable request never records a payment", async () => {
    const capturePayment = jest.fn();
    const request = { id: "r1", tenant, invoice, amountMinor: 200000, payeeName: "Test Gym", upiId: tenant.directUpiId, settingsRevision: 1, expiresAt: new Date(Date.now() + 60000) };
    const service = new DirectUpiService({ directUpiRequest: { findUnique: async () => request } } as any, { capturePayment } as any);
    expect((await service.detail(randomBytes(32).toString("base64url"))).upiUri).toContain("upi://pay?");
    expect(capturePayment).not.toHaveBeenCalled();
  });
  it("records only an explicit bank-verified payment using the existing billing ledger", async () => {
    const capturePayment = jest.fn().mockResolvedValue({ receiptNumber: "RCT1" });
    const service = new DirectUpiService({} as any, { capturePayment } as any);
    const dto = { amountMinor: 4000, reference: "abc123456789", idempotencyKey: "request1", bankCreditVerified: false };
    await expect(service.confirm(staff, "i1", dto)).rejects.toThrow("Verify the credit"); expect(capturePayment).not.toHaveBeenCalled();
    await service.confirm(staff, "i1", { ...dto, bankCreditVerified: true });
    expect(capturePayment).toHaveBeenCalledWith(staff, expect.objectContaining({ invoiceId: "i1", amountMinor: 4000, method: "UPI", providerRef: "ABC123456789", note: expect.stringContaining("Bank credit verified by staff") }), undefined);
  });
  it("rejects a reused UPI credit reference before issuing another receipt", async () => {
    const tx = { invoice: { findFirst: async () => invoice }, payment: { findFirst: jest.fn().mockResolvedValue({ id: "already-recorded" }), create: jest.fn() } };
    const service = new BillingService({ payment: { findUnique: async () => null }, $transaction: (fn: any) => fn(tx) } as any);
    await expect(service.capturePayment(staff, { invoiceId: "i1", amountMinor: 5000, method: "UPI", bankCreditVerified: true, providerRef: "abc123456789", idempotencyKey: "new-key" })).rejects.toThrow("already been recorded");
    expect(tx.payment.create).not.toHaveBeenCalled();
    expect(tx.payment.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: "t1", status: "CAPTURED", OR: expect.arrayContaining([{ upiReference: "ABC123456789" }]) }) }));
  });
});
