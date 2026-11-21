ALTER TABLE "Driver" ADD COLUMN "operatorId" TEXT;

ALTER TABLE "Driver" ADD CONSTRAINT "Driver_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Driver_operatorId_idx" ON "Driver"("operatorId");
