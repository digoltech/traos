ALTER TABLE "FinanceLedger" ADD COLUMN "settlementId" TEXT;
ALTER TABLE "FinanceLedger" ADD CONSTRAINT "FinanceLedger_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "Settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "FinanceLedger_settlementId_idx" ON "FinanceLedger"("settlementId");
