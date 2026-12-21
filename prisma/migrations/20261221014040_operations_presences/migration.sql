-- CreateEnum
CREATE TYPE "Universe" AS ENUM ('HALO', 'TERRIUM');

-- CreateEnum
CREATE TYPE "OperationStatus" AS ENUM ('BROUILLON', 'OUVERTE', 'TERMINEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "PresenceAnswer" AS ENUM ('PRESENT', 'ABSENT', 'INCERTAIN');

-- CreateEnum
CREATE TYPE "SiteSyncStatus" AS ENUM ('EN_ATTENTE', 'ENVOYEE', 'AUCUN_COMPTE', 'A_VERIFIER');

-- CreateTable
CREATE TABLE "Operation" (
    "id" TEXT NOT NULL,
    "universe" "Universe" NOT NULL DEFAULT 'HALO',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "status" "OperationStatus" NOT NULL DEFAULT 'BROUILLON',
    "createdByDiscordId" TEXT NOT NULL,
    "announceMessageId" TEXT,
    "staffMessageId" TEXT,
    "reminderSentAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "validationDraft" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Operation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperationResponse" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "discordId" TEXT NOT NULL,
    "answer" "PresenceAnswer" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OperationResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperationAttendance" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "discordId" TEXT NOT NULL,
    "validatedByDiscordId" TEXT NOT NULL,
    "validatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "siteStatus" "SiteSyncStatus" NOT NULL DEFAULT 'EN_ATTENTE',
    "siteAttempts" INTEGER NOT NULL DEFAULT 0,
    "siteLastError" TEXT,
    "siteSentAt" TIMESTAMP(3),

    CONSTRAINT "OperationAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Operation_status_startsAt_idx" ON "Operation"("status", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "OperationResponse_operationId_discordId_key" ON "OperationResponse"("operationId", "discordId");

-- CreateIndex
CREATE INDEX "OperationAttendance_siteStatus_idx" ON "OperationAttendance"("siteStatus");

-- CreateIndex
CREATE UNIQUE INDEX "OperationAttendance_operationId_discordId_key" ON "OperationAttendance"("operationId", "discordId");

-- AddForeignKey
ALTER TABLE "OperationResponse" ADD CONSTRAINT "OperationResponse_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "Operation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationAttendance" ADD CONSTRAINT "OperationAttendance_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "Operation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
