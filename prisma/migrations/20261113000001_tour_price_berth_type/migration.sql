ALTER TABLE "TripPrice" ADD COLUMN "berthType" TEXT;

UPDATE "TripPrice"
SET "berthType" = "seatType",
    "label" = CASE
      WHEN "label" = 'AC — Upper' THEN 'AC · Sleeper · Upper berth'
      WHEN "label" = 'AC — Lower' THEN 'AC · Sleeper · Lower berth'
      WHEN "label" = 'Non AC — Upper' THEN 'Non AC · Sleeper · Upper berth'
      WHEN "label" = 'Non AC — Lower' THEN 'Non AC · Sleeper · Lower berth'
      ELSE "label"
    END,
    "seatType" = 'SLEEPER'
WHERE "kind" = 'PRICE' AND "seatType" IN ('UPPER', 'LOWER');
