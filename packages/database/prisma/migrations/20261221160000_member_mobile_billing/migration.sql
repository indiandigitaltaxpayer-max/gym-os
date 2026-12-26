ALTER TABLE "MemberPaymentLink" ALTER COLUMN "createdByUserId" DROP NOT NULL;
ALTER TABLE "DirectUpiRequest" ALTER COLUMN "createdByUserId" DROP NOT NULL;
CREATE INDEX "Invoice_tenantId_memberId_status_dueAt_idx" ON "Invoice"("tenantId", "memberId", "status", "dueAt");
