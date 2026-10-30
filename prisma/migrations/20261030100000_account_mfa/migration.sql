CREATE TABLE "AccountMfa" (
  "userId" TEXT NOT NULL PRIMARY KEY,
  "method" TEXT NOT NULL,
  "encryptedSecret" TEXT,
  "lastUsedStep" BIGINT,
  "recoveryHashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AccountMfa_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AccountSecurityChallenge" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "codeHash" TEXT,
  "encryptedSecret" TEXT,
  "pendingEmail" TEXT,
  "passwordVersion" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AccountSecurityChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AccountSecurityChallenge_tokenHash_key" ON "AccountSecurityChallenge"("tokenHash");
CREATE INDEX "AccountSecurityChallenge_userId_purpose_expiresAt_idx" ON "AccountSecurityChallenge"("userId", "purpose", "expiresAt");
