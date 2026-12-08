CREATE TABLE "GymRazorpayConnection" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE,
  "mode" TEXT NOT NULL,
  "merchantId" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "publicToken" TEXT NOT NULL,
  "accessTokenEncrypted" TEXT,
  "refreshTokenEncrypted" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "refreshExpiresAt" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'CONNECTED',
  "lastCheckedAt" TIMESTAMP(3),
  "tokenUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GymRazorpayConnection_mode_check" CHECK ("mode" IN ('test', 'live')),
  CONSTRAINT "GymRazorpayConnection_status_check" CHECK ("status" IN ('CONNECTED', 'DISCONNECTED', 'REVOKED', 'RECONNECT_REQUIRED'))
);
CREATE INDEX "GymRazorpayConnection_tenantId_mode_status_idx" ON "GymRazorpayConnection"("tenantId", "mode", "status");
CREATE UNIQUE INDEX "GymRazorpayConnection_active_merchant" ON "GymRazorpayConnection"("merchantId", "mode") WHERE "status" = 'CONNECTED';
CREATE UNIQUE INDEX "GymRazorpayConnection_active_tenant" ON "GymRazorpayConnection"("tenantId", "mode") WHERE "status" = 'CONNECTED';
CREATE TABLE "GymRazorpayOAuthState" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "stateHash" TEXT NOT NULL UNIQUE,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3)
);
CREATE INDEX "GymRazorpayOAuthState_expiresAt_idx" ON "GymRazorpayOAuthState"("expiresAt");
ALTER TABLE "MemberPaymentLink" ADD COLUMN "connectionId" TEXT REFERENCES "GymRazorpayConnection"("id");
CREATE INDEX "MemberPaymentLink_connectionId_idx" ON "MemberPaymentLink"("connectionId");
-- Old member links retain history but cannot create new orders using platform credentials.
UPDATE "MemberPaymentLink" SET "revokedAt" = CURRENT_TIMESTAMP WHERE "status" <> 'CAPTURED' AND "revokedAt" IS NULL;
