-- Reject mismatched tenant/branch relationships even if an application write is faulty.
-- Validate against a restored staging backup before deployment. Existing invalid
-- rows cause the entire migration to roll back; never repair ownership by guessing.
BEGIN;

CREATE UNIQUE INDEX "Branch_id_agencyId_key" ON "Branch"("id", "agencyId");
CREATE UNIQUE INDEX "Bus_id_agencyId_branchId_key" ON "Bus"("id", "agencyId", "branchId");
CREATE UNIQUE INDEX "Driver_id_agencyId_branchId_key" ON "Driver"("id", "agencyId", "branchId");
CREATE UNIQUE INDEX "Route_id_agencyId_key" ON "Route"("id", "agencyId");
CREATE UNIQUE INDEX "Trip_id_agencyId_branchId_key" ON "Trip"("id", "agencyId", "branchId");

ALTER TABLE "User" ADD CONSTRAINT "User_branch_requires_agency_check" CHECK ("branchId" IS NULL OR "agencyId" IS NOT NULL);
ALTER TABLE "User" ADD CONSTRAINT "User_branchId_agencyId_fkey" FOREIGN KEY ("branchId", "agencyId") REFERENCES "Branch"("id", "agencyId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "Bus" ADD CONSTRAINT "Bus_branchId_agencyId_fkey" FOREIGN KEY ("branchId", "agencyId") REFERENCES "Branch"("id", "agencyId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "Driver" ADD CONSTRAINT "Driver_branchId_agencyId_fkey" FOREIGN KEY ("branchId", "agencyId") REFERENCES "Branch"("id", "agencyId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_branchId_agencyId_fkey" FOREIGN KEY ("branchId", "agencyId") REFERENCES "Branch"("id", "agencyId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_routeId_agencyId_fkey" FOREIGN KEY ("routeId", "agencyId") REFERENCES "Route"("id", "agencyId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_busId_agencyId_branchId_fkey" FOREIGN KEY ("busId", "agencyId", "branchId") REFERENCES "Bus"("id", "agencyId", "branchId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_driverId_agencyId_branchId_fkey" FOREIGN KEY ("driverId", "agencyId", "branchId") REFERENCES "Driver"("id", "agencyId", "branchId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_tripId_agencyId_branchId_fkey" FOREIGN KEY ("tripId", "agencyId", "branchId") REFERENCES "Trip"("id", "agencyId", "branchId") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "User" DROP CONSTRAINT "User_branchId_fkey";
ALTER TABLE "Bus" DROP CONSTRAINT "Bus_branchId_fkey";
ALTER TABLE "Driver" DROP CONSTRAINT "Driver_branchId_fkey";
ALTER TABLE "Trip" DROP CONSTRAINT "Trip_branchId_fkey";
ALTER TABLE "Trip" DROP CONSTRAINT "Trip_busId_fkey";
ALTER TABLE "Trip" DROP CONSTRAINT "Trip_driverId_fkey";
ALTER TABLE "Trip" DROP CONSTRAINT "Trip_routeId_fkey";
ALTER TABLE "Booking" DROP CONSTRAINT "Booking_tripId_fkey";

COMMIT;
