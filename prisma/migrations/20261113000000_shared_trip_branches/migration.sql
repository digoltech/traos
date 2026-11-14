ALTER TABLE "Trip" ADD COLUMN "branchIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
UPDATE "Trip" SET "branchIds" = ARRAY["branchId"];

CREATE UNIQUE INDEX "Trip_id_agencyId_key" ON "Trip"("id", "agencyId");

ALTER TABLE "Booking" DROP CONSTRAINT "Booking_tripId_agencyId_branchId_fkey";
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_tripId_agencyId_fkey"
  FOREIGN KEY ("tripId", "agencyId") REFERENCES "Trip"("id", "agencyId")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "Customer" DROP CONSTRAINT "Customer_tripId_agencyId_branchId_fkey";
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_tripId_agencyId_fkey"
  FOREIGN KEY ("tripId", "agencyId") REFERENCES "Trip"("id", "agencyId")
  ON DELETE RESTRICT ON UPDATE RESTRICT;
