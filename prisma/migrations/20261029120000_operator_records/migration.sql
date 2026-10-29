CREATE TABLE "Operator" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Operator_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Operator_agencyId_name_key" ON "Operator"("agencyId", "name");
CREATE INDEX "Operator_agencyId_createdAt_idx" ON "Operator"("agencyId", "createdAt");

INSERT INTO "Operator" ("id", "agencyId", "name", "createdAt", "updatedAt")
SELECT 'op_' || md5("agencyId" || ':' || lower(btrim("operatorName"))),
       "agencyId",
       min(btrim("operatorName")),
       CURRENT_TIMESTAMP,
       CURRENT_TIMESTAMP
FROM "Bus"
WHERE "operatorName" IS NOT NULL AND btrim("operatorName") <> ''
GROUP BY "agencyId", lower(btrim("operatorName"));

ALTER TABLE "Bus" ADD COLUMN "operatorId" TEXT;

UPDATE "Bus" AS bus
SET "operatorId" = operator."id",
    "operatorName" = operator."name"
FROM "Operator" AS operator
WHERE operator."agencyId" = bus."agencyId"
  AND lower(operator."name") = lower(btrim(bus."operatorName"));

UPDATE "Bus"
SET "operatorName" = NULL
WHERE "operatorName" IS NOT NULL AND btrim("operatorName") = '';

ALTER TABLE "Operator"
  ADD CONSTRAINT "Operator_agencyId_fkey"
  FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Bus"
  ADD CONSTRAINT "Bus_operatorId_fkey"
  FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE SET NULL ON UPDATE CASCADE;
