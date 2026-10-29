ALTER TABLE "Trip"
  ADD COLUMN "returnDate" DATE,
  ADD COLUMN "durationDays" INTEGER,
  ALTER COLUMN "departureTime" DROP NOT NULL;

ALTER TABLE "TripItineraryStop"
  ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'STOP',
  ADD COLUMN "title" TEXT,
  ADD COLUMN "dayNumber" INTEGER,
  ADD COLUMN "visitDate" DATE,
  ADD COLUMN "overnight" TEXT,
  ALTER COLUMN "place" DROP NOT NULL,
  ALTER COLUMN "arrivalTime" DROP NOT NULL,
  ALTER COLUMN "departureTime" DROP NOT NULL;

CREATE TABLE "TripPrice" (
  "id" TEXT NOT NULL,
  "tripId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'PRICE',
  "label" TEXT NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "amountType" TEXT NOT NULL DEFAULT 'FIXED',
  "basis" TEXT NOT NULL DEFAULT 'PERSON',
  "audience" TEXT,
  "details" TEXT,
  CONSTRAINT "TripPrice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TripPrice_tripId_sequence_key" ON "TripPrice"("tripId", "sequence");
ALTER TABLE "TripPrice" ADD CONSTRAINT "TripPrice_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TripDraft" (
  "id" TEXT NOT NULL,
  "agencyId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "tripCode" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TripDraft_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TripDraft_agencyId_updatedAt_idx" ON "TripDraft"("agencyId", "updatedAt");
ALTER TABLE "TripDraft" ADD CONSTRAINT "TripDraft_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE;
