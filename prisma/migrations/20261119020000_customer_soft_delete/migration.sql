ALTER TABLE "Customer" ADD COLUMN "deletedAt" TIMESTAMP(3);
CREATE INDEX "Customer_agencyId_deletedAt_idx" ON "Customer"("agencyId", "deletedAt");
