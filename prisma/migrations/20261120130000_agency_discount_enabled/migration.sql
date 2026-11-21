ALTER TABLE "Agency"
ADD COLUMN "discountEnabled" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Agency"
SET "discountEnabled" = true
WHERE "maxDiscountValue" > 0;
