ALTER TABLE "Trip" ADD COLUMN "seriesId" TEXT;
CREATE INDEX "Trip_agencyId_seriesId_travelDate_idx" ON "Trip"("agencyId", "seriesId", "travelDate");
