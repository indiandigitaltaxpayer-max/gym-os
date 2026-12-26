import { InvoiceStatus } from "@gym/database";

export type MemberPaymentScope = { tenantId: string; memberId: string };

export const payableInvoiceStatuses: InvoiceStatus[] = [InvoiceStatus.OPEN, InvoiceStatus.PARTIALLY_PAID];
export const mobileCheckoutLifetimeMs = 30 * 60_000;
