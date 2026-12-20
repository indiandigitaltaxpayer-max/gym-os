CREATE TABLE "MemberMobileAccount" (
    "memberId" TEXT NOT NULL,
    "passwordHash" TEXT,
    "activationHash" TEXT,
    "activationEndsAt" TIMESTAMP(3),
    "loginWindowEndsAt" TIMESTAMP(3),
    "loginAttempts" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "MemberMobileAccount_pkey" PRIMARY KEY ("memberId")
);

CREATE TABLE "MemberMobileSession" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "accessHash" TEXT NOT NULL,
    "accessEndsAt" TIMESTAMP(3) NOT NULL,
    "refreshHash" TEXT NOT NULL,
    "refreshEndsAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MemberMobileSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MemberMobileAccount_activationHash_key" ON "MemberMobileAccount"("activationHash");
CREATE UNIQUE INDEX "MemberMobileSession_accessHash_key" ON "MemberMobileSession"("accessHash");
CREATE UNIQUE INDEX "MemberMobileSession_refreshHash_key" ON "MemberMobileSession"("refreshHash");
CREATE INDEX "MemberMobileSession_memberId_idx" ON "MemberMobileSession"("memberId");

ALTER TABLE "MemberMobileAccount" ADD CONSTRAINT "MemberMobileAccount_memberId_fkey"
    FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MemberMobileSession" ADD CONSTRAINT "MemberMobileSession_memberId_fkey"
    FOREIGN KEY ("memberId") REFERENCES "MemberMobileAccount"("memberId") ON DELETE CASCADE ON UPDATE CASCADE;
