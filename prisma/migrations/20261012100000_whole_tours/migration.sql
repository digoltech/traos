CREATE TYPE "TripType" AS ENUM ('TRANSPORT', 'TOUR');

ALTER TABLE "Trip" ADD COLUMN "type" "TripType" NOT NULL DEFAULT 'TRANSPORT',
ADD COLUMN "capacity" INTEGER,
ALTER COLUMN "busId" DROP NOT NULL,
ALTER COLUMN "driverId" DROP NOT NULL;

ALTER TABLE "Booking" ALTER COLUMN "boardingStopId" DROP NOT NULL,
ALTER COLUMN "dropOffStopId" DROP NOT NULL;
ALTER TABLE "BookingPassenger" ALTER COLUMN "seatName" DROP NOT NULL;

CREATE TABLE "TripItineraryStop" (
  "id" TEXT NOT NULL,
  "tripId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "place" TEXT NOT NULL,
  "arrivalTime" TIMESTAMP(3) NOT NULL,
  "departureTime" TIMESTAMP(3) NOT NULL,
  "notes" TEXT,
  CONSTRAINT "TripItineraryStop_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TripItineraryStop_tripId_sequence_key" ON "TripItineraryStop"("tripId", "sequence");
ALTER TABLE "TripItineraryStop" ADD CONSTRAINT "TripItineraryStop_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TourHold" (
  "id" TEXT NOT NULL,
  "tripId" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "heldById" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TourHold_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TourHold_token_key" ON "TourHold"("token");
CREATE INDEX "TourHold_tripId_expiresAt_idx" ON "TourHold"("tripId", "expiresAt");
ALTER TABLE "TourHold" ADD CONSTRAINT "TourHold_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;
