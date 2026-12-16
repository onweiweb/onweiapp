-- Meta tracking page: test code and domain verification settings, and a log of every server event sent to Meta with retries; WhatsApp "finish your order" message type (additive only).
-- AlterEnum
ALTER TYPE "WhatsAppPurpose" ADD VALUE 'CHECKOUT_REMINDER';

-- CreateEnum
CREATE TYPE "MetaEventStatus" AS ENUM ('SENT', 'RETRYING', 'FAILED');

-- CreateTable
CREATE TABLE "MetaSetting" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "testEventCode" TEXT,
    "domainVerification" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedByStaffId" TEXT,

    CONSTRAINT "MetaSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetaEventLog" (
    "id" TEXT NOT NULL,
    "eventName" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "status" "MetaEventStatus" NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "error" TEXT,
    "test" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3),

    CONSTRAINT "MetaEventLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MetaEventLog_createdAt_idx" ON "MetaEventLog"("createdAt");

-- CreateIndex
CREATE INDEX "MetaEventLog_status_nextAttemptAt_idx" ON "MetaEventLog"("status", "nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "MetaEventLog_eventName_eventId_key" ON "MetaEventLog"("eventName", "eventId");
