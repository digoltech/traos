BEGIN;
ALTER TABLE "AdminChallenge" ADD COLUMN "passwordVersion" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AdminChallenge" ALTER COLUMN "passwordVersion" DROP DEFAULT;
UPDATE "AdminChallenge" SET "consumedAt" = CURRENT_TIMESTAMP WHERE "consumedAt" IS NULL;
COMMIT;
