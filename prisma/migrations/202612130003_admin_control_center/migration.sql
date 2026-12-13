ALTER TABLE "UserSubscription"
  ADD CONSTRAINT "UserSubscription_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PaymentMethod" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "instructions" TEXT NOT NULL,
  "accountName" TEXT,
  "accountRef" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PaymentMethod_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PaymentMethod_key_key" ON "PaymentMethod"("key");
CREATE INDEX "PaymentMethod_enabled_sortOrder_idx" ON "PaymentMethod"("enabled", "sortOrder");

CREATE TABLE "PaymentRecord" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "amountUsd" DOUBLE PRECISION NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "paymentMethodId" TEXT,
  "reference" TEXT NOT NULL,
  "proofUrl" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "reviewedBy" TEXT,
  "adminNote" TEXT,
  CONSTRAINT "PaymentRecord_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PaymentRecord_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "PaymentMethod"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "PaymentRecord_status_submittedAt_idx" ON "PaymentRecord"("status", "submittedAt");
CREATE INDEX "PaymentRecord_userId_submittedAt_idx" ON "PaymentRecord"("userId", "submittedAt");

CREATE TABLE "AppearanceSettings" (
  "id" TEXT NOT NULL DEFAULT 'global',
  "settings" JSONB NOT NULL,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AppearanceSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlanConfiguration" (
  "id" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "priceUsd" DOUBLE PRECISION NOT NULL,
  "interval" TEXT NOT NULL DEFAULT 'month',
  "monthlyTokenLimit" INTEGER,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlanConfiguration_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlanConfiguration_planId_key" ON "PlanConfiguration"("planId");
