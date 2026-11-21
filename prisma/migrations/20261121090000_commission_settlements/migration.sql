ALTER TYPE "LedgerType" ADD VALUE IF NOT EXISTS 'COMMISSION_ADJUSTMENT';

ALTER TABLE "Settlement"
  ADD COLUMN "periodFrom" TIMESTAMP(3),
  ADD COLUMN "periodTo" TIMESTAMP(3),
  ADD COLUMN "commissionMode" TEXT,
  ADD COLUMN "commissionValue" DECIMAL(12,2),
  ADD COLUMN "eligibleBase" DECIMAL(12,2),
  ADD COLUMN "targetCommission" DECIMAL(12,2),
  ADD COLUMN "idempotencyKey" TEXT;

CREATE UNIQUE INDEX "Settlement_idempotencyKey_key" ON "Settlement"("idempotencyKey");

CREATE TABLE "CommissionSettlementBooking" (
  "settlementId" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "entitlementBefore" DECIMAL(12,2) NOT NULL,
  "entitlementAfter" DECIMAL(12,2) NOT NULL,
  "paidAmount" DECIMAL(12,2) NOT NULL,
  CONSTRAINT "CommissionSettlementBooking_pkey" PRIMARY KEY ("settlementId", "bookingId"),
  CONSTRAINT "CommissionSettlementBooking_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "Settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CommissionSettlementBooking_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "CommissionSettlementBooking_bookingId_idx" ON "CommissionSettlementBooking"("bookingId");
