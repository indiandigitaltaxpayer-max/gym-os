-- CreateEnum
ALTER TYPE "PlatformAuditAction" ADD VALUE 'CREATE_TENANT_CHARGE';
ALTER TYPE "PlatformAuditAction" ADD VALUE 'CAPTURE_TENANT_CHARGE';

-- CreateTable
CREATE TABLE "MemberPaymentLink" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "razorpayOrderId" TEXT,
    "razorpayPaymentId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MemberPaymentLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformCharge" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "createdByPlatformAdminId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "tokenHash" TEXT NOT NULL,
    "razorpayOrderId" TEXT,
    "razorpayPaymentId" TEXT,
    "dueAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MemberPaymentLink_tokenHash_key" ON "MemberPaymentLink"("tokenHash");
CREATE UNIQUE INDEX "MemberPaymentLink_razorpayOrderId_key" ON "MemberPaymentLink"("razorpayOrderId");
CREATE UNIQUE INDEX "MemberPaymentLink_razorpayPaymentId_key" ON "MemberPaymentLink"("razorpayPaymentId");
CREATE INDEX "MemberPaymentLink_tenantId_invoiceId_status_idx" ON "MemberPaymentLink"("tenantId", "invoiceId", "status");
CREATE INDEX "MemberPaymentLink_expiresAt_idx" ON "MemberPaymentLink"("expiresAt");
CREATE UNIQUE INDEX "PlatformCharge_tokenHash_key" ON "PlatformCharge"("tokenHash");
CREATE UNIQUE INDEX "PlatformCharge_razorpayOrderId_key" ON "PlatformCharge"("razorpayOrderId");
CREATE UNIQUE INDEX "PlatformCharge_razorpayPaymentId_key" ON "PlatformCharge"("razorpayPaymentId");
CREATE INDEX "PlatformCharge_tenantId_status_createdAt_idx" ON "PlatformCharge"("tenantId", "status", "createdAt");
CREATE INDEX "PlatformCharge_expiresAt_idx" ON "PlatformCharge"("expiresAt");

-- AddForeignKey
ALTER TABLE "MemberPaymentLink" ADD CONSTRAINT "MemberPaymentLink_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MemberPaymentLink" ADD CONSTRAINT "MemberPaymentLink_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MemberPaymentLink" ADD CONSTRAINT "MemberPaymentLink_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlatformCharge" ADD CONSTRAINT "PlatformCharge_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlatformCharge" ADD CONSTRAINT "PlatformCharge_createdByPlatformAdminId_fkey" FOREIGN KEY ("createdByPlatformAdminId") REFERENCES "PlatformAdmin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
