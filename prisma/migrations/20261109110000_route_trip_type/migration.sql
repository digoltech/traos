ALTER TABLE "Route" ADD COLUMN "type" "TripType" NOT NULL DEFAULT 'TRANSPORT';
DROP INDEX "Route_agencyId_code_key";

-- Existing routes used only by tours belong in the tour selector.
UPDATE "Route" AS route
SET "type" = 'TOUR'
WHERE EXISTS (
  SELECT 1 FROM "Trip" AS trip
  WHERE trip."routeId" = route."id" AND trip."type" = 'TOUR'
)
AND NOT EXISTS (
  SELECT 1 FROM "Trip" AS trip
  WHERE trip."routeId" = route."id" AND trip."type" = 'TRANSPORT'
);

-- Split a shared legacy route so each trip type retains its own route.
DO $$
DECLARE
  original "Route"%ROWTYPE;
  tour_route_id text;
BEGIN
  FOR original IN
    SELECT route.* FROM "Route" AS route
    WHERE EXISTS (SELECT 1 FROM "Trip" AS trip WHERE trip."routeId" = route."id" AND trip."type" = 'TOUR')
      AND EXISTS (SELECT 1 FROM "Trip" AS trip WHERE trip."routeId" = route."id" AND trip."type" = 'TRANSPORT')
  LOOP
    tour_route_id := gen_random_uuid()::text;
    INSERT INTO "Route" (
      "id", "agencyId", "name", "code", "source", "destination", "description",
      "type", "status", "createdAt", "updatedAt", "deletedAt", "purgeAt",
      "deletionGroupId", "purgedAt"
    ) VALUES (
      tour_route_id, original."agencyId", original."name",
      original."code",
      original."source", original."destination", original."description",
      'TOUR', original."status", original."createdAt", now(), original."deletedAt",
      original."purgeAt", original."deletionGroupId", original."purgedAt"
    );
    UPDATE "Trip" SET "routeId" = tour_route_id
    WHERE "routeId" = original."id" AND "type" = 'TOUR';
  END LOOP;
END $$;

CREATE UNIQUE INDEX "Route_agencyId_type_code_key" ON "Route"("agencyId", "type", "code");
CREATE INDEX "Route_agencyId_type_status_idx" ON "Route"("agencyId", "type", "status");
