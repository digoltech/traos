-- CreateIndex
CREATE INDEX "Booking_agencyId_status_createdAt_idx" ON "Booking"("agencyId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Booking_tripId_createdAt_idx" ON "Booking"("tripId", "createdAt");

-- CreateIndex
CREATE INDEX "Customer_agencyId_deletedAt_createdAt_idx" ON "Customer"("agencyId", "deletedAt", "createdAt");

-- CreateIndex
CREATE INDEX "FinanceLedger_agencyId_type_createdAt_idx" ON "FinanceLedger"("agencyId", "type", "createdAt");

-- CreateIndex
CREATE INDEX "Trip_agencyId_deletedAt_travelDate_idx" ON "Trip"("agencyId", "deletedAt", "travelDate");

-- CreateIndex
CREATE INDEX "Trip_agencyId_deletedAt_status_departureTime_idx" ON "Trip"("agencyId", "deletedAt", "status", "departureTime");
