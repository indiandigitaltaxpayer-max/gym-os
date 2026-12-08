ALTER TABLE "Tenant" ADD COLUMN "directUpiId" TEXT, ADD COLUMN "directUpiPayeeName" TEXT,
  ADD COLUMN "directUpiEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "directUpiRevision" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "DirectUpiRequest" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE,
  "invoiceId" TEXT NOT NULL REFERENCES "Invoice"("id") ON DELETE CASCADE,
  "createdByUserId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL UNIQUE,
  "amountMinor" INTEGER NOT NULL CHECK ("amountMinor" > 0),
  "upiId" TEXT NOT NULL,
  "payeeName" TEXT NOT NULL,
  "settingsRevision" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "DirectUpiRequest_tenantId_invoiceId_idx" ON "DirectUpiRequest"("tenantId", "invoiceId");
CREATE INDEX "DirectUpiRequest_expiresAt_idx" ON "DirectUpiRequest"("expiresAt");
ALTER TABLE "Payment" ADD COLUMN "upiReference" TEXT;
-- Preserve history; reserve each existing captured UPI reference once, even if
-- legacy duplicates exist. Reversals release the canonical reservation.
WITH candidates AS (
  SELECT "id", UPPER(REGEXP_REPLACE(TRIM("providerRef"), '\s+', '', 'g')) AS ref,
    ROW_NUMBER() OVER (PARTITION BY "tenantId", UPPER(REGEXP_REPLACE(TRIM("providerRef"), '\s+', '', 'g')) ORDER BY "createdAt", "id") AS seq
  FROM "Payment" WHERE "method" = 'UPI' AND "status" = 'CAPTURED' AND TRIM(COALESCE("providerRef", '')) <> ''
)
UPDATE "Payment" p SET "upiReference" = c.ref FROM candidates c WHERE p."id" = c."id" AND c.seq = 1;
CREATE UNIQUE INDEX "Payment_tenantId_upiReference_key" ON "Payment"("tenantId", "upiReference");
