CREATE TABLE "Customer" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "agencyId" TEXT NOT NULL,
  "branchId" TEXT,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL DEFAULT '',
  "phone" TEXT NOT NULL,
  "email" TEXT,
  "leadSource" TEXT NOT NULL,
  "leadDetails" TEXT,
  "address" TEXT,
  "notes" TEXT,
  "tripId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Customer_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Customer_branchId_agencyId_fkey" FOREIGN KEY ("branchId", "agencyId") REFERENCES "Branch"("id", "agencyId") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "Customer_tripId_agencyId_branchId_fkey" FOREIGN KEY ("tripId", "agencyId", "branchId") REFERENCES "Trip"("id", "agencyId", "branchId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "Customer_agencyId_firstName_lastName_phone_key" ON "Customer"("agencyId", "firstName", "lastName", "phone");
CREATE INDEX "Customer_agencyId_branchId_createdAt_idx" ON "Customer"("agencyId", "branchId", "createdAt");
CREATE INDEX "Customer_tripId_agencyId_branchId_idx" ON "Customer"("tripId", "agencyId", "branchId");
DO $$ DECLARE api_role TEXT; BEGIN FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP EXECUTE format('REVOKE ALL ON TABLE "Customer" FROM %I', api_role); END LOOP; END $$;
