import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { PrismaService } from "../common/prisma.service";
import { BillingService } from "../billing/billing.service";
import type { AuthPrincipal } from "../auth/auth.types";
import { ConfirmDirectUpiDto, CreateDirectUpiDto, SaveDirectUpiDto } from "./direct-upi.dto";
import { mobileCheckoutLifetimeMs, payableInvoiceStatuses, type MemberPaymentScope } from "./member-payment-scope";

export function directUpiUri(request: { id: string; upiId: string; payeeName: string; amountMinor: number }, invoiceNumber: string) {
  const params = new URLSearchParams({ pa: request.upiId, pn: request.payeeName, am: (request.amountMinor / 100).toFixed(2), cu: "INR", tr: `UPI${request.id.replace(/-/g, "")}`.slice(0, 35), tn: `Membership fee ${invoiceNumber}`.slice(0, 80) });
  return `upi://pay?${params}`;
}

@Injectable()
export class DirectUpiService {
  constructor(private readonly prisma: PrismaService, private readonly billing: BillingService) {}
  private owner(user: AuthPrincipal) { if (!user.roles.includes("Owner")) throw new ForbiddenException("Only the gym Owner can configure UPI payments"); }
  private staff(user: AuthPrincipal) { if (!user.permissions.includes("payment.write")) throw new ForbiddenException("Payment permission required"); }
  private safeSettings(tenant: { directUpiId: string | null; directUpiPayeeName: string | null; directUpiEnabled: boolean; directUpiRevision: number }) {
    return { upiId: tenant.directUpiId, payeeName: tenant.directUpiPayeeName, enabled: tenant.directUpiEnabled, revision: tenant.directUpiRevision };
  }
  async settings(user: AuthPrincipal) {
    this.owner(user);
    return this.safeSettings(await this.prisma.tenant.findUniqueOrThrow({ where: { id: user.tenantId } }));
  }
  async saveSettings(user: AuthPrincipal, dto: SaveDirectUpiDto, ipAddress?: string) {
    this.owner(user);
    if (!dto.accountConfirmed) throw new BadRequestException("Confirm the gym receiving account before saving");
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${user.tenantId} FOR UPDATE`;
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: user.tenantId } });
      if (tenant.directUpiRevision !== dto.revision) throw new ConflictException("UPI settings changed. Reload before saving.");
      const updated = await tx.tenant.update({ where: { id: tenant.id }, data: { directUpiId: dto.upiId.trim().toLowerCase(), directUpiPayeeName: dto.payeeName.trim(), directUpiEnabled: dto.enabled, directUpiRevision: { increment: 1 } } });
      await tx.auditEvent.create({ data: { tenantId: tenant.id, actorUserId: user.userId, action: "UPDATE", entityType: "DirectUpiSettings", entityId: tenant.id, ipAddress, metadata: { before: this.safeSettings(tenant), after: this.safeSettings(updated) } } });
      return this.safeSettings(updated);
    });
  }
  async create(user: AuthPrincipal, invoiceId: string, dto: CreateDirectUpiDto, ipAddress?: string) {
    this.staff(user);
    return this.createRequest(user, invoiceId, dto.expiryDays * 86_400_000, ipAddress);
  }
  createMobileRequest(member: MemberPaymentScope, invoiceId: string, ipAddress?: string) {
    return this.createRequest(member, invoiceId, mobileCheckoutLifetimeMs, ipAddress);
  }
  private async createRequest(actor: AuthPrincipal | MemberPaymentScope, invoiceId: string, lifetimeMs: number, ipAddress?: string) {
    const { tenantId } = actor;
    const member = "memberId" in actor ? actor : null;
    const scope = "memberId" in actor ? { memberId: actor.memberId } : { branchId: { in: actor.branchIds } };
    const actorUserId = "userId" in actor ? actor.userId : undefined;
    const token = randomBytes(32).toString("base64url");
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${tenantId} FOR SHARE`;
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
      const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId, ...scope }, include: { member: { select: { firstName: true, phone: true } } } });
      if (!invoice) throw new NotFoundException("Invoice not found");
      if (!tenant.directUpiEnabled || !tenant.directUpiId || !tenant.directUpiPayeeName) throw new BadRequestException("Ask the gym Owner to enable direct UPI in Payment settings");
      if (tenant.currency !== "INR") throw new BadRequestException("Direct UPI requires an INR invoice");
      const balance = invoice.totalMinor - invoice.paidMinor;
      if (!payableInvoiceStatuses.includes(invoice.status) || balance <= 0) throw new BadRequestException("This invoice has no payable balance");
      const request = await tx.directUpiRequest.create({ data: { id: randomUUID(), tenantId, invoiceId, createdByUserId: actorUserId, tokenHash: createHash("sha256").update(token).digest("hex"), amountMinor: balance, upiId: tenant.directUpiId, payeeName: tenant.directUpiPayeeName, settingsRevision: tenant.directUpiRevision, expiresAt: new Date(Date.now() + lifetimeMs) } });
      await tx.auditEvent.create({ data: { tenantId, actorUserId, action: "CREATE", entityType: "DirectUpiRequest", entityId: request.id, ipAddress, metadata: { invoiceId, amountMinor: balance, upiId: request.upiId, expiresAt: request.expiresAt.toISOString(), ...(member ? { memberId: member.memberId, channel: "mobile" } : {}) } } });
      const url = `${process.env.WEB_ORIGIN ?? "http://localhost:3000"}/upi/${token}`;
      const gymName = tenant.brandName ?? tenant.name;
      const message = `Hi ${invoice.member.firstName}, ₹${(balance / 100).toFixed(2)} is due for your membership at ${gymName} (invoice ${invoice.invoiceNumber}). Pay here: ${url}\nAfter paying, reply in this chat with your screenshot and UPI transaction reference. The gym will verify the bank credit before recording payment.`;
      const digits = invoice.member.phone.replace(/\D/g, "");
      const phone = digits.length === 10 ? `91${digits}` : digits.length === 12 && digits.startsWith("91") ? digits : null;
      return { id: request.id, url, message, whatsappUrl: phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : null, upiUri: directUpiUri(request, invoice.invoiceNumber), amountMinor: balance, expiresAt: request.expiresAt };
    });
  }
  async detail(token: string) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new NotFoundException("Payment request not found");
    const request = await this.prisma.directUpiRequest.findUnique({ where: { tokenHash: createHash("sha256").update(token).digest("hex") }, include: { tenant: true, invoice: true } });
    if (!request) throw new NotFoundException("Payment request not found");
    const { tenant, invoice } = request;
    let status = "AWAITING_STAFF_CONFIRMATION";
    if (invoice.status === "PAID") status = "PAID";
    else if (!["ACTIVE", "TRIAL"].includes(tenant.status) || !payableInvoiceStatuses.includes(invoice.status) || !tenant.directUpiEnabled || tenant.directUpiRevision !== request.settingsRevision || tenant.directUpiId !== request.upiId || request.expiresAt <= new Date()) status = "UNAVAILABLE";
    else if (invoice.totalMinor - invoice.paidMinor !== request.amountMinor) status = "BALANCE_CHANGED";
    return { status, selfService: request.createdByUserId === null, title: tenant.brandName ?? tenant.name, brandColor: tenant.brandColor, invoiceNumber: invoice.invoiceNumber, amountMinor: request.amountMinor, currency: "INR", payeeName: request.payeeName, upiId: request.upiId, expiresAt: request.expiresAt, upiUri: status === "AWAITING_STAFF_CONFIRMATION" ? directUpiUri(request, invoice.invoiceNumber) : null };
  }
  async confirm(user: AuthPrincipal, invoiceId: string, dto: ConfirmDirectUpiDto, ipAddress?: string) {
    this.staff(user);
    if (!dto.bankCreditVerified) throw new BadRequestException("Verify the credit in the gym bank account before recording payment");
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    if (dto.paidAt && (dto.paidAt.length === 10 ? dto.paidAt > today : new Date(dto.paidAt) > new Date())) throw new BadRequestException("Payment date cannot be in the future");
    return this.billing.capturePayment(user, { invoiceId, amountMinor: dto.amountMinor, method: "UPI", bankCreditVerified: true, providerRef: dto.reference.trim().toUpperCase(), idempotencyKey: dto.idempotencyKey, note: `[Bank credit verified by staff] ${dto.note?.trim() ?? ""}`, paidAt: dto.paidAt }, ipAddress);
  }
}
