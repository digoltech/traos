-- A concurrent migration dropped the purge indexes after the retention migration.
CREATE INDEX IF NOT EXISTS "User_purgeAt_idx" ON "User"("purgeAt");
CREATE INDEX IF NOT EXISTS "UserDocument_purgeAt_idx" ON "UserDocument"("purgeAt");
CREATE INDEX IF NOT EXISTS "Agency_purgeAt_idx" ON "Agency"("purgeAt");
CREATE INDEX IF NOT EXISTS "Branch_purgeAt_idx" ON "Branch"("purgeAt");
CREATE INDEX IF NOT EXISTS "Role_purgeAt_idx" ON "Role"("purgeAt");
CREATE INDEX IF NOT EXISTS "Bus_purgeAt_idx" ON "Bus"("purgeAt");
CREATE INDEX IF NOT EXISTS "Operator_purgeAt_idx" ON "Operator"("purgeAt");
CREATE INDEX IF NOT EXISTS "Driver_purgeAt_idx" ON "Driver"("purgeAt");
CREATE INDEX IF NOT EXISTS "Route_purgeAt_idx" ON "Route"("purgeAt");
CREATE INDEX IF NOT EXISTS "Stop_purgeAt_idx" ON "Stop"("purgeAt");
CREATE INDEX IF NOT EXISTS "Trip_purgeAt_idx" ON "Trip"("purgeAt");
CREATE INDEX IF NOT EXISTS "TripDraft_purgeAt_idx" ON "TripDraft"("purgeAt");
CREATE INDEX IF NOT EXISTS "Notification_purgeAt_idx" ON "Notification"("purgeAt");
