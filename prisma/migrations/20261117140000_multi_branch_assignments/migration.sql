ALTER TABLE "User" ADD COLUMN "branchIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Bus" ADD COLUMN "branchIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Driver" ADD COLUMN "branchIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "User" SET "branchIds" = ARRAY["branchId"] WHERE "branchId" IS NOT NULL;
UPDATE "Bus" SET "branchIds" = ARRAY["branchId"];
UPDATE "Driver" SET "branchIds" = ARRAY["branchId"];

CREATE UNIQUE INDEX "Bus_id_agencyId_key" ON "Bus"("id", "agencyId");
CREATE UNIQUE INDEX "Driver_id_agencyId_key" ON "Driver"("id", "agencyId");
CREATE INDEX "User_branchIds_idx" ON "User" USING GIN ("branchIds");
CREATE INDEX "Bus_branchIds_idx" ON "Bus" USING GIN ("branchIds");
CREATE INDEX "Driver_branchIds_idx" ON "Driver" USING GIN ("branchIds");

ALTER TABLE "Trip" DROP CONSTRAINT "Trip_busId_agencyId_branchId_fkey";
ALTER TABLE "Trip" DROP CONSTRAINT "Trip_driverId_agencyId_branchId_fkey";
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_busId_agencyId_fkey" FOREIGN KEY ("busId", "agencyId") REFERENCES "Bus"("id", "agencyId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_driverId_agencyId_fkey" FOREIGN KEY ("driverId", "agencyId") REFERENCES "Driver"("id", "agencyId") ON DELETE RESTRICT ON UPDATE RESTRICT;
