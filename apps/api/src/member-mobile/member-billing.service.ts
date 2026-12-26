import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PaymentStatus, Prisma } from "@gym/database";
import { PrismaService } from "../common/prisma.service";
import { DirectUpiService } from "../payments/direct-upi.service";
import { payableInvoiceStatuses } from "../payments/member-payment-scope";
import { PaymentsService } from "../payments/payments.service";
import { MemberMobileService } from "./member-mobile.service";

const pageSize = 20;
export const checkoutMethods = ["RAZORPAY", "DIRECT_UPI"] as const;
export type CheckoutMethod = typeof checkoutMethods[number];
const receiptFields = {
  id: true, receiptNumber: true, amountMinor: true, paidAt: true, method: true,
  invoice: { select: { invoiceNumber: true, branch: { select: { name: true } } } },
} satisfies Prisma.PaymentSelect;
const confirmedReceipt = { status: PaymentStatus.CAPTURED, receiptNumber: { not: null } };

function page<T extends { id: string }>(rows: T[]) {
  const items = rows.slice(0, pageSize);
  return { items, nextCursor: rows.length > pageSize ? items[pageSize - 1].id : null };
}

@Injectable()
export class MemberBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly members: MemberMobileService,
    private readonly payments: PaymentsService,
    private readonly directUpi: DirectUpiService,
  ) {}

  async dues(before: string | undefined, authorization?: string) {
    const { id: memberId, tenantId, tenant: { currency, timezone } } = await this.members.signedInMember(authorization);
    const scope = { memberId, tenantId };
    const cursor = before ? await this.prisma.invoice.findFirst({ where: { ...scope, id: before }, select: { id: true, dueAt: true } }) : null;
    if (before && !cursor) throw new BadRequestException("This page is no longer available. Refresh dues.");
    const [invoices, tenant, razorpay] = await Promise.all([
      this.prisma.invoice.findMany({
        where: {
          ...scope, status: { in: payableInvoiceStatuses }, totalMinor: { gt: this.prisma.invoice.fields.paidMinor },
          ...(cursor ? { OR: [{ dueAt: { gt: cursor.dueAt } }, { dueAt: cursor.dueAt, id: { gt: cursor.id } }] } : {}),
        },
        select: { id: true, invoiceNumber: true, dueAt: true, totalMinor: true, paidMinor: true },
        orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: pageSize + 1,
      }),
      this.prisma.tenant.findUniqueOrThrow({
        where: { id: tenantId }, select: { directUpiEnabled: true, directUpiId: true, directUpiPayeeName: true },
      }),
      this.payments.memberCheckoutAvailable(tenantId),
    ]);
    const methods: CheckoutMethod[] = [];
    if (razorpay) methods.push("RAZORPAY");
    if (currency === "INR" && tenant.directUpiEnabled && tenant.directUpiId && tenant.directUpiPayeeName) methods.push("DIRECT_UPI");
    return { ...page(invoices), currency, timezone, methods };
  }

  async receipts(before: string | undefined, authorization?: string) {
    const { id: memberId, tenantId, tenant: { currency, timezone } } = await this.members.signedInMember(authorization);
    const scope = { tenantId, invoice: { memberId, tenantId } };
    const cursor = before ? await this.prisma.payment.findFirst({ where: { ...scope, id: before }, select: { id: true, paidAt: true } }) : null;
    if (before && !cursor) throw new BadRequestException("This page is no longer available. Refresh receipts.");
    const receipts = await this.prisma.payment.findMany({
      where: {
        ...scope, ...confirmedReceipt,
        ...(cursor ? { OR: [{ paidAt: { lt: cursor.paidAt } }, { paidAt: cursor.paidAt, id: { lt: cursor.id } }] } : {}),
      },
      select: receiptFields,
      orderBy: [{ paidAt: "desc" }, { id: "desc" }], take: pageSize + 1,
    });
    return { ...page(receipts), currency, timezone };
  }

  async receipt(receiptId: string, authorization?: string) {
    const member = await this.members.signedInMember(authorization);
    const { tenantId, tenant } = member;
    const receipt = await this.prisma.payment.findFirst({
      where: { id: receiptId, tenantId, invoice: { memberId: member.id, tenantId }, ...confirmedReceipt },
      select: receiptFields,
    });
    if (!receipt) throw new NotFoundException("Receipt is no longer available.");
    return {
      ...receipt, currency: tenant.currency, timezone: tenant.timezone,
      gymName: tenant.brandName?.trim() || tenant.name,
      memberName: `${member.firstName} ${member.lastName}`, memberNumber: member.memberNumber,
    };
  }

  async checkout(invoiceId: string, method: CheckoutMethod, authorization?: string, ipAddress?: string) {
    const { id: memberId, tenantId } = await this.members.signedInMember(authorization);
    const member = { tenantId, memberId };
    const checkout = method === "DIRECT_UPI"
      ? await this.directUpi.createMobileRequest(member, invoiceId, ipAddress)
      : await this.payments.createMobileLink(member, invoiceId, ipAddress);
    return { url: checkout.url, expiresAt: checkout.expiresAt };
  }
}
