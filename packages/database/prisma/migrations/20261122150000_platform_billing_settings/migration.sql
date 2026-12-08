CREATE TABLE "PlatformBillingSettings" (
  "id" TEXT NOT NULL DEFAULT 'platform',
  "taxRateBps" INTEGER,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformBillingSettings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PlatformBillingSettings_tax_check" CHECK ("taxRateBps" BETWEEN 0 AND 10000)
);
CREATE TABLE "PlatformSubscriptionPlan" (
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "months" INTEGER NOT NULL,
  "subtotalMinor" INTEGER NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformSubscriptionPlan_pkey" PRIMARY KEY ("code"),
  CONSTRAINT "PlatformSubscriptionPlan_price_check" CHECK ("subtotalMinor" > 0),
  CONSTRAINT "PlatformSubscriptionPlan_months_check" CHECK ("months" IN (1, 3, 6, 12))
);
INSERT INTO "PlatformBillingSettings" ("id") VALUES ('platform');
INSERT INTO "PlatformSubscriptionPlan" ("code", "name", "months", "subtotalMinor") VALUES
 ('MONTHLY', 'Monthly', 1, 200000),
 ('QUARTERLY', 'Quarterly', 3, 550000),
 ('HALF_YEARLY', 'Half-yearly', 6, 1050000),
 ('YEARLY', 'Yearly', 12, 2000000);
