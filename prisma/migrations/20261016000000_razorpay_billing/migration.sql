BEGIN;
-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "billingInterval" TEXT NOT NULL DEFAULT 'monthly',
ADD COLUMN     "billingProvider" TEXT NOT NULL DEFAULT 'LEGACY',
ADD COLUMN     "cancelAt" TIMESTAMP(3),
ADD COLUMN     "currentAttemptId" TEXT,
ADD COLUMN     "graceEndsAt" TIMESTAMP(3),
ADD COLUMN     "lockToken" TEXT,
ADD COLUMN     "lockUntil" TIMESTAMP(3),
ADD COLUMN     "pendingAttemptId" TEXT,
ADD COLUMN     "selectedPlanSlug" TEXT NOT NULL DEFAULT 'plus',
ADD COLUMN     "trialStartedAt" TIMESTAMP(3),
ADD COLUMN     "trialUsedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SubscriptionInvoice" ADD COLUMN     "providerInvoiceId" TEXT,
ADD COLUMN     "providerPaymentId" TEXT;

-- CreateTable
CREATE TABLE "BillingPlan" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingPrice" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "interval" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "providerPlanId" TEXT NOT NULL,
    "providerMode" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingAttempt" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "priceId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'CREATING',
    "providerSubscriptionId" TEXT,
    "providerStatus" TEXT,
    "providerCustomerId" TEXT,
    "startAt" TIMESTAMP(3) NOT NULL,
    "trialStartedAt" TIMESTAMP(3),
    "trialEndsAt" TIMESTAMP(3),
    "authorizedAt" TIMESTAMP(3),
    "paidThroughAt" TIMESTAMP(3),
    "cancelRequestedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingWebhookEvent" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "BillingWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingJob" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "runAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BillingPlan_slug_key" ON "BillingPlan"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "BillingPrice_providerPlanId_key" ON "BillingPrice"("providerPlanId");

-- CreateIndex
CREATE INDEX "BillingPrice_planId_interval_enabled_idx" ON "BillingPrice"("planId", "interval", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "BillingAttempt_providerSubscriptionId_key" ON "BillingAttempt"("providerSubscriptionId");

-- CreateIndex
CREATE INDEX "BillingAttempt_agencyId_createdAt_idx" ON "BillingAttempt"("agencyId", "createdAt");

-- CreateIndex
CREATE INDEX "BillingAttempt_state_updatedAt_idx" ON "BillingAttempt"("state", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "BillingJob_key_key" ON "BillingJob"("key");

-- CreateIndex
CREATE INDEX "BillingJob_completedAt_runAt_lockedUntil_idx" ON "BillingJob"("completedAt", "runAt", "lockedUntil");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionInvoice_providerInvoiceId_key" ON "SubscriptionInvoice"("providerInvoiceId");

-- AddForeignKey
ALTER TABLE "BillingPrice" ADD CONSTRAINT "BillingPrice_planId_fkey" FOREIGN KEY ("planId") REFERENCES "BillingPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingAttempt" ADD CONSTRAINT "BillingAttempt_priceId_fkey" FOREIGN KEY ("priceId") REFERENCES "BillingPrice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Draft catalog: no invented prices, and all pre-existing subscriptions stay LEGACY.
INSERT INTO "BillingPlan" ("id", "slug", "name", "description", "sortOrder", "enabled", "updatedAt") VALUES
('billing_plus', 'plus', 'Plus', 'Bring your daily travel operations together.', 0, false, CURRENT_TIMESTAMP),
('billing_pro', 'pro', 'Pro', 'A shared workspace for your growing travel business.', 1, false, CURRENT_TIMESTAMP),
('billing_premium', 'premium', 'Premium', 'Your complete travel operations workspace.', 2, false, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

ALTER TABLE "BillingPrice" ADD CONSTRAINT "BillingPrice_amount_check" CHECK ("amountPaise" > 0);
ALTER TABLE "BillingPrice" ADD CONSTRAINT "BillingPrice_interval_check" CHECK ("interval" IN ('monthly', 'yearly'));
CREATE UNIQUE INDEX "BillingPrice_one_enabled_interval" ON "BillingPrice" ("planId", "interval", "providerMode") WHERE "enabled" = true;
ALTER TABLE "BillingAttempt" ADD CONSTRAINT "BillingAttempt_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE RESTRICT;

ALTER TABLE "BillingJob" ADD COLUMN "lockToken" TEXT;

COMMIT;
