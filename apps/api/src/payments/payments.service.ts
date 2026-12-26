import { GymPaymentConnectionsService } from "./gym-payment-connections.service";
import { addMonths } from "../subscriptions/subscription-policy";
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { AuditAction, InvoiceStatus, PaymentMethod, PaymentStatus, PlatformAuditAction, Prisma } from "@gym/database";
import { createHash, randomBytes } from "node:crypto";
import type { AuthPrincipal } from "../auth/auth.types";
import { PrismaService } from "../common/prisma.service";
import type { PlatformPrincipal } from "../platform/platform.types";
import { CreateMemberPaymentLinkDto, CreatePlatformChargeDto, VerifyCheckoutDto } from "./payments.dto";
import { RazorpayService } from "./razorpay.service";
import { mobileCheckoutLifetimeMs, payableInvoiceStatuses, type MemberPaymentScope } from "./member-payment-scope";

type LinkKind = "member" | "platform";

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService, private readonly razorpay: RazorpayService, private readonly gymConnections: GymPaymentConnectionsService) {}

  async createMemberLink(principal: AuthPrincipal, invoiceId: string, dto: CreateMemberPaymentLinkDto, ipAddress?: string) {
    this.requirePaymentWrite(principal);
    return this.createInvoiceLink(principal, invoiceId, this.expiry(dto.expiresAt), ipAddress);
  }

  async memberCheckoutAvailable(tenantId: string) {
    return (await this.gymConnections.readiness(tenantId)).status === "CONNECTED";
  }

  createMobileLink(member: MemberPaymentScope, invoiceId: string, ipAddress?: string) {
    return this.createInvoiceLink(member, invoiceId, new Date(Date.now() + mobileCheckoutLifetimeMs), ipAddress);
  }

  private async createInvoiceLink(actor: AuthPrincipal | MemberPaymentScope, invoiceId: string, expiresAt: Date, ipAddress?: string) {
    const { tenantId } = actor;
    const scope = "memberId" in actor ? { memberId: actor.memberId } : { branchId: { in: actor.branchIds } };
    const invoice = await this.prisma.invoice.findFirst({ where: { id: invoiceId, tenantId, ...scope, status: { in: payableInvoiceStatuses } }, include: { tenant: { select: { currency: true } } } });
    if (!invoice) throw new NotFoundException("Payable invoice not found");
    const amountMinor = invoice.totalMinor - invoice.paidMinor;
    if (amountMinor <= 0) throw new BadRequestException("Invoice is already paid");
    const context = await this.gymConnections.credentials(tenantId);
    const token = this.token();
    const link = await this.prisma.$transaction(async (tx) => {
      const actorUserId = "userId" in actor ? actor.userId : undefined;
      const created = await tx.memberPaymentLink.create({ data: { connectionId: context.connectionId, tenantId, invoiceId, createdByUserId: actorUserId, tokenHash: this.hash(token), amountMinor, currency: invoice.tenant.currency, expiresAt } });
      await tx.auditEvent.create({ data: { tenantId, actorUserId, action: AuditAction.PAYMENT, entityType: "MemberPaymentLink", entityId: created.id, ipAddress, metadata: { invoiceId, amountMinor, expiresAt, ...("memberId" in actor ? { memberId: actor.memberId, channel: "mobile" } : {}) } } });
      return created;
    });
    return { id: link.id, url: this.publicUrl(token), amountMinor, currency: link.currency, expiresAt: link.expiresAt };
  }

  async createPlatformCharge(principal: PlatformPrincipal, tenantId: string, dto: CreatePlatformChargeDto, ipAddress?: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true, currency: true } });
    if (!tenant) throw new NotFoundException("Gym tenant not found");
    const token = this.token();
    const charge = await this.prisma.$transaction(async (tx) => {
      const created = await tx.platformCharge.create({ data: { tenantId, createdByPlatformAdminId: principal.platformAdminId, description: dto.description.trim(), amountMinor: dto.amountMinor, currency: tenant.currency, tokenHash: this.hash(token), dueAt: dto.dueAt ? new Date(dto.dueAt) : null, expiresAt: this.expiry(dto.expiresAt) } });
      await tx.platformAuditEvent.create({ data: { platformAdminId: principal.platformAdminId, tenantId, action: PlatformAuditAction.CREATE_TENANT_CHARGE, entityType: "PlatformCharge", entityId: created.id, ipAddress, metadata: { amountMinor: created.amountMinor, currency: created.currency, description: created.description } } });
      return created;
    });
    return { id: charge.id, tenantName: tenant.name, url: this.publicUrl(token), amountMinor: charge.amountMinor, currency: charge.currency, expiresAt: charge.expiresAt };
  }

  listPlatformCharges(tenantId: string) {
    return this.prisma.platformCharge.findMany({ where: { tenantId }, select: { id: true, description: true, amountMinor: true, currency: true, status: true, dueAt: true, expiresAt: true, paidAt: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 50 });
  }

  async publicDetail(token: string) {
    const resolved = await this.resolve(token);
    if (resolved.kind === "member") {
      const { link } = resolved;
      const status = link.invoice.status === InvoiceStatus.PAID ? PaymentStatus.CAPTURED : link.status;
      return { kind: "member", status, expired: this.memberUnavailable(link), title: link.tenant.brandName ?? link.tenant.name, brandColor: link.tenant.brandColor, description: `Membership payment for ${link.invoice.member.firstName} ${link.invoice.member.lastName}`, amountMinor: link.invoice.totalMinor - link.invoice.paidMinor, currency: link.currency, expiresAt: link.expiresAt };
    }
    const { charge } = resolved;
    return { kind: "platform", status: charge.status, expired: this.unavailable(charge), title: "Gym Growth OS", description: charge.description, subtotalMinor: charge.subtotalMinor, taxMinor: charge.taxMinor, taxRateBps: charge.taxRateBps, amountMinor: charge.amountMinor, currency: charge.currency, expiresAt: charge.expiresAt, keyId: this.razorpay.keyId };
  }

  async checkout(token: string) {
    const resolved = await this.resolve(token);
    if (resolved.kind === "member") {
      const { link } = resolved;
      this.requireAvailable(link);
      const balance = link.invoice.totalMinor - link.invoice.paidMinor;
      if (balance <= 0) throw new BadRequestException("This invoice is already paid");
      if (link.amountMinor !== balance) throw new BadRequestException("This link is no longer valid because the invoice balance changed");
      if (this.memberUnavailable(link) || !link.connectionId) throw new BadRequestException("This gym payment link is unavailable. Ask the gym for a new link.");
      const context = await this.gymConnections.credentials(link.tenantId, link.connectionId);
      return this.prisma.$transaction(async tx => {
        // Reuse the provider order across payment links for the same invoice balance.
        await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${link.invoiceId} FOR UPDATE`;
        const fresh = await tx.memberPaymentLink.findUniqueOrThrow({ where: { id: link.id }, include: { invoice: true } });
        this.requireAvailable(fresh);
        if (!payableInvoiceStatuses.includes(fresh.invoice.status) || fresh.invoice.totalMinor - fresh.invoice.paidMinor !== fresh.amountMinor) throw new BadRequestException("Invoice balance changed. Open an updated payment link.");
        let orderId = fresh.razorpayOrderId;
        if (!orderId) {
          const existing = await tx.memberPaymentLink.findFirst({
            where: {
              tenantId: fresh.tenantId, invoiceId: fresh.invoiceId, connectionId: fresh.connectionId,
              amountMinor: fresh.amountMinor, currency: fresh.currency, revokedAt: null,
              razorpayOrderId: { not: null }, status: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED] },
            },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { razorpayOrderId: true },
          });
          orderId = existing?.razorpayOrderId ?? null;
        }
        if (!orderId) {
          const order = await this.gymConnections.request<{ id: string }>(context, "/orders", { amount: fresh.amountMinor, currency: fresh.currency, receipt: `member_${fresh.id}`, notes: { kind: "member", linkId: fresh.id } });
          orderId = order.id;
          await tx.memberPaymentLink.update({ where: { id: fresh.id }, data: { razorpayOrderId: orderId } });
        }
        return { key: context.keyId, orderId, amountMinor: fresh.amountMinor, currency: fresh.currency, name: link.tenant.brandName ?? link.tenant.name, description: `Invoice ${link.invoice.invoiceNumber}`, prefill: { name: `${link.invoice.member.firstName} ${link.invoice.member.lastName}`, email: link.invoice.member.email ?? undefined, contact: link.invoice.member.phone ?? undefined } };
      }, { timeout: 25000 });
    }
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${resolved.charge.tenantId} FOR UPDATE`;
      const charge = await tx.platformCharge.findUniqueOrThrow({ where: { id: resolved.charge.id } });
      this.requireAvailable(charge);
      const order = charge.razorpayOrderId ? { id: charge.razorpayOrderId } : await this.razorpay.createOrder(charge.amountMinor, charge.currency, `platform_${charge.id}`, { kind: "platform", chargeId: charge.id, tenantId: charge.tenantId });
      if (!charge.razorpayOrderId) await tx.platformCharge.update({ where: { id: charge.id }, data: { razorpayOrderId: order.id } });
      return { key: this.razorpay.keyId, orderId: order.id, amountMinor: charge.amountMinor, currency: charge.currency, name: "Gym Growth OS", description: charge.description };
    }, { timeout: 20000 });
  }

  async verify(token: string, dto: VerifyCheckoutDto) {
    const resolved = await this.resolve(token);
    if (resolved.kind === "member") {
      const link = resolved.link;
      if (!link.connectionId) throw new BadRequestException("Legacy gym payment link cannot be verified through the platform account");
      const expectedOrder = dto.razorpayOrderId;
      const orderLink = link.razorpayOrderId ? link : await this.prisma.memberPaymentLink.findUnique({ where: { razorpayOrderId: expectedOrder } });
      if (!orderLink || orderLink.razorpayOrderId !== expectedOrder || orderLink.tenantId !== link.tenantId ||
          orderLink.invoiceId !== link.invoiceId || orderLink.connectionId !== link.connectionId ||
          orderLink.amountMinor !== link.amountMinor || orderLink.currency !== link.currency) {
        throw new BadRequestException("Payment order does not match this link");
      }
      const context = await this.gymConnections.credentials(link.tenantId, link.connectionId);
      if (!this.razorpay.verifyCheckout(expectedOrder, dto.razorpayPaymentId, dto.razorpaySignature, context.checkoutSecret)) throw new BadRequestException("Payment verification failed");
      const payment = await this.gymConnections.request<{ order_id: string; id: string; status: string; amount: number; currency: string; method?: string }>(context, `/payments/${encodeURIComponent(dto.razorpayPaymentId)}`);
      if (payment.id !== dto.razorpayPaymentId || payment.order_id !== expectedOrder || payment.status !== "captured") throw new BadRequestException("Payment has not been captured");
      await this.capture("member", expectedOrder, payment.id, payment.amount, payment.currency, payment.method);
    } else {
      const expectedOrder = resolved.charge.razorpayOrderId;
      if (!expectedOrder || expectedOrder !== dto.razorpayOrderId) throw new BadRequestException("Payment order does not match this link");
      if (!this.razorpay.verifyCheckout(expectedOrder, dto.razorpayPaymentId, dto.razorpaySignature)) throw new BadRequestException("Payment verification failed");
      const payment = await this.razorpay.payment(dto.razorpayPaymentId);
      if (payment.id !== dto.razorpayPaymentId || payment.order_id !== expectedOrder || payment.status !== "captured") throw new BadRequestException("Payment has not been captured");
      await this.capture("platform", expectedOrder, payment.id, payment.amount, payment.currency, payment.method);
    }
    return { verified: true };
  }

  async webhook(rawBody: Buffer, signature?: string) {
    if (!this.razorpay.verifyWebhook(rawBody, signature)) throw new ForbiddenException("Invalid Razorpay webhook signature");
    const payload = JSON.parse(rawBody.toString("utf8")) as { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; method?: string } } } };
    const payment = payload.payload?.payment?.entity;
    if (!payment?.id || !payment.order_id || !payment.amount || !payment.currency) return { accepted: true };
    if (payload.event === "payment.captured") await this.captureByOrder(payment.order_id, payment.id, payment.amount, payment.currency, payment.method);
    if (payload.event === "payment.failed") await this.markFailed(payment.order_id);
    return { accepted: true };
  }

  async gymWebhook(rawBody: Buffer, signature?: string) {
    const secret = process.env.RAZORPAY_OAUTH_WEBHOOK_SECRET;
    if (!secret || !this.razorpay.verifyWebhook(rawBody, signature, secret)) throw new ForbiddenException("Invalid gym payment webhook signature");
    const payload = JSON.parse(rawBody.toString("utf8")) as { account_id?: string; event?: string; created_at?: number; payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; method?: string; status?: string } } } };
    if (!payload.account_id || !["test", "live"].includes(process.env.RAZORPAY_OAUTH_MODE ?? "")) throw new BadRequestException("Gym webhook account is missing");
    if (payload.event === "account.app.authorization_revoked") {
      if (!Number.isFinite(payload.created_at)) throw new BadRequestException("Invalid authorization event timestamp");
      await this.prisma.$transaction(async tx => {
        const rows = await tx.gymRazorpayConnection.findMany({ where: { merchantId: payload.account_id, mode: process.env.RAZORPAY_OAUTH_MODE, clientId: process.env.RAZORPAY_OAUTH_CLIENT_ID, status: { in: ["CONNECTED", "RECONNECT_REQUIRED"] }, createdAt: { lte: new Date(payload.created_at! * 1000 + 999) } } });
        for (const row of rows) {
          await tx.gymRazorpayConnection.update({ where: { id: row.id }, data: { status: "REVOKED", accessTokenEncrypted: null, refreshTokenEncrypted: null } });
          await tx.memberPaymentLink.updateMany({ where: { connectionId: row.id, revokedAt: null, status: { not: "CAPTURED" } }, data: { revokedAt: new Date() } });
          await tx.auditEvent.create({ data: { tenantId: row.tenantId, action: "UPDATE", entityType: "GymPaymentConnection", entityId: row.id, metadata: { event: "REVOKED", merchantId: row.merchantId } } });
        }
      });
      return { accepted: true };
    }
    const payment = payload.payload?.payment?.entity;
    if (!payment?.id || !payment.order_id) return { accepted: true };
    const link = await this.prisma.memberPaymentLink.findUnique({ where: { razorpayOrderId: payment.order_id }, include: { connection: true } });
    if (!link) return { accepted: true };
    if (!link.connection || link.connection.merchantId !== payload.account_id || link.connection.mode !== process.env.RAZORPAY_OAUTH_MODE || link.connection.clientId !== process.env.RAZORPAY_OAUTH_CLIENT_ID) throw new BadRequestException("Gym payment account does not match the order");
    if (payload.event === "payment.captured") {
      if (payment.status !== "captured" || !Number.isInteger(payment.amount) || !payment.currency) throw new BadRequestException("Invalid captured payment event");
      await this.capture("member", payment.order_id, payment.id, payment.amount!, payment.currency, payment.method);
    }
    if (payload.event === "payment.failed") await this.prisma.memberPaymentLink.updateMany({ where: { id: link.id, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.FAILED } });
    return { accepted: true };
  }

  private async captureByOrder(orderId: string, paymentId: string, amountMinor: number, currency: string, method?: string) {
    const platform = await this.prisma.platformCharge.findUnique({ where: { razorpayOrderId: orderId } });
    if (platform) return this.capture("platform", orderId, paymentId, amountMinor, currency, method);
    return undefined;
  }

  private async capture(kind: LinkKind, orderId: string, paymentId: string, amountMinor: number, currency: string, method?: string) {
    if (kind === "platform") {
      return this.prisma.$transaction(async (tx) => {
        const initial = await tx.platformCharge.findUnique({ where: { razorpayOrderId: orderId } });
        if (!initial) throw new NotFoundException("Platform charge not found");
        await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${initial.tenantId} FOR UPDATE`;
        const charge = await tx.platformCharge.findUnique({ where: { razorpayOrderId: orderId } });
        if (!charge) throw new NotFoundException("Platform charge not found");
        if (charge.razorpayPaymentId === paymentId || charge.status === PaymentStatus.CAPTURED) return charge;
        if (charge.amountMinor !== amountMinor || charge.currency !== currency) throw new BadRequestException("Payment amount does not match the platform charge");
        const updated = await tx.platformCharge.update({ where: { id: charge.id }, data: { status: PaymentStatus.CAPTURED, razorpayPaymentId: paymentId, paidAt: new Date() } });
        if (charge.subscriptionMonths) {
          const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: charge.tenantId } });
          const start = new Date(Math.max(Date.now(), tenant.subscriptionPaidUntil?.getTime() ?? 0, tenant.trialEndsAt?.getTime() ?? 0));
          await tx.tenant.update({ where: { id: tenant.id }, data: { subscriptionPlan: charge.subscriptionPlanCode!, subscriptionPaidUntil: addMonths(start, charge.subscriptionMonths) } });
        }
        await tx.platformAuditEvent.create({ data: { platformAdminId: charge.createdByPlatformAdminId, tenantId: charge.tenantId, action: PlatformAuditAction.CAPTURE_TENANT_CHARGE, entityType: "PlatformCharge", entityId: charge.id, metadata: { amountMinor, paymentId, method } } });
        return updated;
      });
    }
    return this.prisma.$transaction(async (tx) => {
      const link = await tx.memberPaymentLink.findUnique({ where: { razorpayOrderId: orderId }, include: { invoice: true } });
      if (!link) throw new NotFoundException("Member payment link not found");
      if (!link.connectionId) throw new BadRequestException("Legacy member payment requires manual reconciliation");
      if (link.razorpayPaymentId === paymentId || link.status === PaymentStatus.CAPTURED) return link;
      const balance = link.invoice.totalMinor - link.invoice.paidMinor;
      if (!payableInvoiceStatuses.includes(link.invoice.status) || link.amountMinor !== amountMinor || link.currency !== currency || balance !== amountMinor) throw new BadRequestException("Payment amount does not match the invoice balance");
      const sequence = await tx.tenant.update({ where: { id: link.tenantId }, data: { receiptSequence: { increment: 1 } }, select: { slug: true, receiptSequence: true } });
      const receiptNumber = `${sequence.slug.toUpperCase()}-RCT-${String(sequence.receiptSequence).padStart(5, "0")}`;
      const recorded = await tx.payment.create({ data: { tenantId: link.tenantId, invoiceId: link.invoiceId, receiptNumber, amountMinor, method: PaymentMethod.ONLINE, provider: "RAZORPAY", providerRef: paymentId, idempotencyKey: `razorpay:${paymentId}`, paidAt: new Date() } });
      await tx.invoice.update({ where: { id: link.invoiceId }, data: { paidMinor: { increment: amountMinor }, status: InvoiceStatus.PAID } });
      const updated = await tx.memberPaymentLink.update({ where: { id: link.id }, data: { status: PaymentStatus.CAPTURED, razorpayPaymentId: paymentId, paidAt: new Date() } });
      await tx.auditEvent.create({ data: { tenantId: link.tenantId, action: AuditAction.PAYMENT, entityType: "Payment", entityId: recorded.id, metadata: { invoiceId: link.invoiceId, amountMinor, paymentId, provider: "RAZORPAY", paymentLinkId: link.id, method } } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  private async markFailed(orderId: string) {
    await this.prisma.platformCharge.updateMany({ where: { razorpayOrderId: orderId, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.FAILED } });
  }

  private async resolve(token: string): Promise<{ kind: "member"; link: any } | { kind: "platform"; charge: any }> {
    const tokenHash = this.hash(token);
    const link = await this.prisma.memberPaymentLink.findUnique({ where: { tokenHash }, include: { connection: { select: { status: true, mode: true, clientId: true } }, tenant: { select: { name: true, brandName: true, brandColor: true, status: true } }, invoice: { include: { member: { select: { firstName: true, lastName: true, email: true, phone: true } } } } } });
    if (link) return { kind: "member", link };
    const charge = await this.prisma.platformCharge.findUnique({ where: { tokenHash } });
    if (charge) return { kind: "platform", charge };
    throw new NotFoundException("Payment link not found");
  }

  private memberUnavailable(link: any) {
    return this.unavailable(link) || !link.connectionId || link.connection?.status !== "CONNECTED" || link.connection?.mode !== process.env.RAZORPAY_OAUTH_MODE || link.connection?.clientId !== process.env.RAZORPAY_OAUTH_CLIENT_ID || !["ACTIVE", "TRIAL"].includes(link.tenant.status) || !payableInvoiceStatuses.includes(link.invoice.status) || link.invoice.totalMinor - link.invoice.paidMinor !== link.amountMinor;
  }

  private unavailable(record: { status: PaymentStatus; expiresAt: Date; revokedAt?: Date | null }) { return record.status === PaymentStatus.CAPTURED || !!record.revokedAt || record.expiresAt <= new Date(); }
  private requireAvailable(record: { status: PaymentStatus; expiresAt: Date; revokedAt?: Date | null }) { if (this.unavailable(record)) throw new BadRequestException("This payment link is no longer available"); }
  private requirePaymentWrite(principal: AuthPrincipal) { if (!principal.permissions.includes("payment.write")) throw new ForbiddenException("Payment permission required"); }
  private token() { return randomBytes(32).toString("base64url"); }
  private hash(token: string) { return createHash("sha256").update(token).digest("hex"); }
  private expiry(value?: string) { const date = value ? new Date(value) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); if (Number.isNaN(date.getTime()) || date <= new Date()) throw new BadRequestException("Payment link expiry must be in the future"); return date; }
  private publicUrl(token: string) { return `${process.env.WEB_ORIGIN ?? "http://localhost:3000"}/pay/${encodeURIComponent(token)}`; }
}
