CREATE TYPE "MemberCustomFieldType" AS ENUM ('TEXT', 'LONG_TEXT', 'NUMBER', 'DATE', 'DROPDOWN', 'CHECKBOX');

CREATE TABLE "MemberCustomField" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "labelKey" TEXT NOT NULL,
  "type" "MemberCustomFieldType" NOT NULL,
  "options" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "required" BOOLEAN NOT NULL DEFAULT false,
  "position" INTEGER NOT NULL DEFAULT 0,
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MemberCustomField_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "MemberCustomFieldValue" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "fieldId" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MemberCustomFieldValue_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Member_tenantId_id_key" ON "Member"("tenantId", "id");
CREATE UNIQUE INDEX "MemberCustomField_tenantId_id_key" ON "MemberCustomField"("tenantId", "id");
CREATE UNIQUE INDEX "MemberCustomField_tenantId_labelKey_key" ON "MemberCustomField"("tenantId", "labelKey");
CREATE INDEX "MemberCustomField_tenantId_archivedAt_position_idx" ON "MemberCustomField"("tenantId", "archivedAt", "position");
CREATE UNIQUE INDEX "MemberCustomFieldValue_tenantId_memberId_fieldId_key" ON "MemberCustomFieldValue"("tenantId", "memberId", "fieldId");
CREATE INDEX "MemberCustomFieldValue_tenantId_fieldId_idx" ON "MemberCustomFieldValue"("tenantId", "fieldId");
ALTER TABLE "MemberCustomField" ADD CONSTRAINT "MemberCustomField_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MemberCustomFieldValue" ADD CONSTRAINT "MemberCustomFieldValue_tenantId_memberId_fkey" FOREIGN KEY ("tenantId", "memberId") REFERENCES "Member"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MemberCustomFieldValue" ADD CONSTRAINT "MemberCustomFieldValue_tenantId_fieldId_fkey" FOREIGN KEY ("tenantId", "fieldId") REFERENCES "MemberCustomField"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
