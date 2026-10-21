ALTER TABLE "Agency"
  ADD COLUMN "signatureUrl" TEXT,
  ADD COLUMN "gstNumber" TEXT,
  ADD COLUMN "websiteUrl" TEXT,
  ADD COLUMN "facebookUrl" TEXT,
  ADD COLUMN "instagramUrl" TEXT,
  ADD COLUMN "xUrl" TEXT,
  ADD COLUMN "linkedinUrl" TEXT;

CREATE TABLE "NotificationTestCooldown" (
  "userId" TEXT PRIMARY KEY,
  "sentAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NotificationTestCooldown_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
