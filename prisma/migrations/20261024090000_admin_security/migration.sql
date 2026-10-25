BEGIN;

ALTER TABLE "Session" ADD COLUMN "realm" TEXT NOT NULL DEFAULT 'CUSTOMER', ADD COLUMN "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, ADD COLUMN "mfaVerifiedAt" TIMESTAMP(3), ADD COLUMN "reauthenticatedAt" TIMESTAMP(3);
ALTER TABLE "PasswordResetOtp" ADD COLUMN "purpose" TEXT NOT NULL DEFAULT 'CUSTOMER';
CREATE TABLE "AdminCredential" ("userId" TEXT PRIMARY KEY, "encryptedSecret" TEXT NOT NULL, "lastUsedStep" BIGINT NOT NULL DEFAULT 0, "recoveryHashes" TEXT[] NOT NULL, "version" INTEGER NOT NULL DEFAULT 1, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL);
CREATE TABLE "AdminChallenge" ("tokenHash" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "purpose" TEXT NOT NULL, "encryptedSecret" TEXT, "credentialVersion" INTEGER, "attempts" INTEGER NOT NULL DEFAULT 0, "expiresAt" TIMESTAMP(3) NOT NULL, "consumedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "AdminChallenge_userId_expiresAt_idx" ON "AdminChallenge"("userId", "expiresAt");
CREATE TABLE "AdminRateLimit" ("key" TEXT PRIMARY KEY, "count" INTEGER NOT NULL DEFAULT 1, "expiresAt" TIMESTAMP(3) NOT NULL);
CREATE INDEX "AdminRateLimit_expiresAt_idx" ON "AdminRateLimit"("expiresAt");
CREATE TABLE "AdminAuthEvent" ("id" TEXT PRIMARY KEY, "userId" TEXT, "action" TEXT NOT NULL, "identifierHash" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "AdminAuthEvent_createdAt_idx" ON "AdminAuthEvent"("createdAt");
CREATE INDEX "AdminAuthEvent_userId_createdAt_idx" ON "AdminAuthEvent"("userId", "createdAt");
-- Cut over existing administrators without affecting customer sessions.
UPDATE "Session" SET "revokedAt" = CURRENT_TIMESTAMP WHERE "userId" IN (SELECT u.id FROM "User" u JOIN "Role" r ON r.id=u."roleId" WHERE r.code='SUPER_ADMIN') AND "revokedAt" IS NULL;

UPDATE "PasswordResetOtp" SET "usedAt" = CURRENT_TIMESTAMP WHERE "userId" IN (SELECT u.id FROM "User" u JOIN "Role" r ON r.id=u."roleId" WHERE r.code='SUPER_ADMIN') AND "usedAt" IS NULL;
UPDATE "EmailVerificationToken" SET "usedAt" = CURRENT_TIMESTAMP WHERE "userId" IN (SELECT u.id FROM "User" u JOIN "Role" r ON r.id=u."roleId" WHERE r.code='SUPER_ADMIN') AND "usedAt" IS NULL;
DO $$ DECLARE api_role TEXT; BEGIN FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP EXECUTE format('REVOKE ALL ON TABLE "AdminCredential", "AdminChallenge", "AdminRateLimit", "AdminAuthEvent" FROM %I', api_role); END LOOP; END $$;
COMMIT;
