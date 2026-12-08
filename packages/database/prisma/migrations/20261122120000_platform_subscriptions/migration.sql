ALTER TABLE "Tenant" ADD COLUMN "trialEndsAt" TIMESTAMP(3), ADD COLUMN "subscriptionPaidUntil" TIMESTAMP(3), ADD COLUMN "accessOverrideUntil" TIMESTAMP(3);
-- Existing local workspaces receive a fresh trial on migration.
UPDATE "Tenant" SET "trialEndsAt" = CURRENT_TIMESTAMP + INTERVAL '1 month';
ALTER TABLE "PlatformCharge" ALTER COLUMN "createdByPlatformAdminId" DROP NOT NULL;
ALTER TABLE "PlatformCharge" ADD COLUMN "subscriptionMonths" INTEGER, ADD COLUMN "subscriptionPlanCode" TEXT, ADD COLUMN "subtotalMinor" INTEGER, ADD COLUMN "taxRateBps" INTEGER, ADD COLUMN "taxMinor" INTEGER;
