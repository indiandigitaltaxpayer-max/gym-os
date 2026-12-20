ALTER TABLE "MemberMobileSession"
    ADD COLUMN "passHash" TEXT,
    ADD COLUMN "passEndsAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "MemberMobileSession_passHash_key" ON "MemberMobileSession"("passHash");
