ALTER TYPE "ExpenseCategory" ADD VALUE IF NOT EXISTS 'VOUCHERS';
ALTER TABLE "Tenant"
  ADD COLUMN "brandTheme" TEXT NOT NULL DEFAULT 'classic-red',
  ADD COLUMN "brandLogoDataUrl" TEXT;
