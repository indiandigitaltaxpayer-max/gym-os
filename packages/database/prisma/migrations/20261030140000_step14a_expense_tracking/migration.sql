CREATE TYPE "ExpenseStatus" AS ENUM ('UNPAID', 'PAID', 'VOID');
CREATE TYPE "ExpenseCategory" AS ENUM ('RENT', 'SALARIES', 'UTILITIES', 'EQUIPMENT', 'MAINTENANCE', 'MARKETING', 'SOFTWARE', 'SUPPLIES', 'OTHER');

ALTER TYPE "AuditAction" ADD VALUE 'CREATE_EXPENSE';
ALTER TYPE "AuditAction" ADD VALUE 'UPDATE_EXPENSE';
ALTER TYPE "AuditAction" ADD VALUE 'MARK_EXPENSE_PAID';
ALTER TYPE "AuditAction" ADD VALUE 'VOID_EXPENSE';

CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "vendor" TEXT,
    "vendorReference" TEXT,
    "note" TEXT,
    "amountMinor" INTEGER NOT NULL,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'UNPAID',
    "incurredAt" TIMESTAMP(3) NOT NULL,
    "dueAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "paymentMethod" "PaymentMethod",
    "createdByUserId" TEXT NOT NULL,
    "updatedByUserId" TEXT,
    "voidedByUserId" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Expense_tenantId_incurredAt_idx" ON "Expense"("tenantId", "incurredAt");
CREATE INDEX "Expense_tenantId_branchId_incurredAt_idx" ON "Expense"("tenantId", "branchId", "incurredAt");
CREATE INDEX "Expense_tenantId_status_paidAt_idx" ON "Expense"("tenantId", "status", "paidAt");

ALTER TABLE "Expense" ADD CONSTRAINT "Expense_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_voidedByUserId_fkey" FOREIGN KEY ("voidedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "Role" SET "permissions" = array_append("permissions", 'expense.manage')
WHERE "name" IN ('Owner', 'Accountant') AND NOT ('expense.manage' = ANY("permissions"));
