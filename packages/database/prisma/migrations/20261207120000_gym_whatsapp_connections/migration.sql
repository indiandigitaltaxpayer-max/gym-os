ALTER TABLE "Tenant" ADD COLUMN "whatsappConnectionRevision" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "GymWhatsAppConnection" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "appId" TEXT NOT NULL,
  "wabaId" TEXT NOT NULL,
  "phoneNumberId" TEXT NOT NULL,
  "displayPhoneNumber" TEXT NOT NULL,
  "verifiedName" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'AUTHORIZED',
  "accessTokenEncrypted" TEXT,
  "expiresAt" TIMESTAMP(3),
  "lastCheckedAt" TIMESTAMP(3),
  "disconnectedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GymWhatsAppConnection_status_check" CHECK ("status" IN ('AUTHORIZED', 'CONNECTED', 'RECONNECT_REQUIRED', 'DISCONNECTED'))
);
CREATE INDEX "GymWhatsAppConnection_tenantId_status_idx" ON "GymWhatsAppConnection"("tenantId", "status");
CREATE INDEX "GymWhatsAppConnection_wabaId_phoneNumberId_idx" ON "GymWhatsAppConnection"("wabaId", "phoneNumberId");
CREATE UNIQUE INDEX "GymWhatsAppConnection_active_tenant" ON "GymWhatsAppConnection"("tenantId") WHERE "status" <> 'DISCONNECTED';
CREATE UNIQUE INDEX "GymWhatsAppConnection_active_waba" ON "GymWhatsAppConnection"("wabaId") WHERE "status" <> 'DISCONNECTED';
CREATE UNIQUE INDEX "GymWhatsAppConnection_active_phone" ON "GymWhatsAppConnection"("phoneNumberId") WHERE "status" <> 'DISCONNECTED';
CREATE TABLE "GymWhatsAppSignupState" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "appId" TEXT NOT NULL,
  "configId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "stateHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "GymWhatsAppSignupState_stateHash_key" ON "GymWhatsAppSignupState"("stateHash");
CREATE INDEX "GymWhatsAppSignupState_tenantId_expiresAt_idx" ON "GymWhatsAppSignupState"("tenantId", "expiresAt");
ALTER TABLE "NotificationEvent" ADD COLUMN "whatsappConnectionId" TEXT;
ALTER TABLE "NotificationEvent" ADD CONSTRAINT "NotificationEvent_whatsappConnectionId_fkey" FOREIGN KEY ("whatsappConnectionId") REFERENCES "GymWhatsAppConnection"("id") ON DELETE SET NULL ON UPDATE CASCADE;
