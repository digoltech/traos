-- User-facing records remain recoverable for six calendar months.
ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "UserDocument" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "Agency" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "Branch" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "Role" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "Bus" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "Operator" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "Driver" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "Route" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "Stop" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "Trip" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "TripDraft" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
ALTER TABLE "Notification" ADD COLUMN "purgeAt" TIMESTAMP(3), ADD COLUMN "deletionGroupId" TEXT, ADD COLUMN "purgedAt" TIMESTAMP(3);
UPDATE "Notification" SET "purgeAt" = "deletedAt" + INTERVAL '6 months' WHERE "deletedAt" IS NOT NULL;

CREATE INDEX "User_purgeAt_idx" ON "User"("purgeAt");
CREATE INDEX "UserDocument_purgeAt_idx" ON "UserDocument"("purgeAt");
CREATE INDEX "Agency_purgeAt_idx" ON "Agency"("purgeAt");
CREATE INDEX "Branch_purgeAt_idx" ON "Branch"("purgeAt");
CREATE INDEX "Role_purgeAt_idx" ON "Role"("purgeAt");
CREATE INDEX "Bus_purgeAt_idx" ON "Bus"("purgeAt");
CREATE INDEX "Operator_purgeAt_idx" ON "Operator"("purgeAt");
CREATE INDEX "Driver_purgeAt_idx" ON "Driver"("purgeAt");
CREATE INDEX "Route_purgeAt_idx" ON "Route"("purgeAt");
CREATE INDEX "Stop_purgeAt_idx" ON "Stop"("purgeAt");
CREATE INDEX "Trip_purgeAt_idx" ON "Trip"("purgeAt");
CREATE INDEX "TripDraft_purgeAt_idx" ON "TripDraft"("purgeAt");
CREATE INDEX "Notification_purgeAt_idx" ON "Notification"("purgeAt");
