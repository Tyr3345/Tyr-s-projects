-- CreateEnum
CREATE TYPE "CommunityStatus" AS ENUM ('NOUVEAU', 'VISITEUR', 'CANDIDAT', 'MEMBRE');

-- CreateEnum
CREATE TYPE "OnboardingStep" AS ENUM ('CHOIX', 'REGLEMENT', 'PRESENTATION', 'PERSONNAGE', 'DISPONIBILITES', 'TERMINE');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('SYSTEME', 'STAFF', 'MEMBRE');

-- CreateTable
CREATE TABLE "Member" (
    "id" TEXT NOT NULL,
    "discordId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL,
    "inGuild" BOOLEAN NOT NULL DEFAULT true,
    "leftAt" TIMESTAMP(3),
    "status" "CommunityStatus" NOT NULL DEFAULT 'NOUVEAU',
    "step" "OnboardingStep" NOT NULL DEFAULT 'CHOIX',
    "welcomeMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RulesAcceptance" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RulesAcceptance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Departure" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "leftAt" TIMESTAMP(3) NOT NULL,
    "username" TEXT NOT NULL,
    "roles" TEXT[],
    "detectedOnStartup" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "reasonByDiscordId" TEXT,
    "reasonAt" TIMESTAMP(3),
    "messageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Departure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorType" "ActorType" NOT NULL,
    "actorDiscordId" TEXT,
    "action" TEXT NOT NULL,
    "targetDiscordId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BotSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotSetting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "Member_discordId_key" ON "Member"("discordId");

-- CreateIndex
CREATE UNIQUE INDEX "RulesAcceptance_memberId_version_key" ON "RulesAcceptance"("memberId", "version");

-- CreateIndex
CREATE INDEX "AuditLog_targetDiscordId_idx" ON "AuditLog"("targetDiscordId");

-- AddForeignKey
ALTER TABLE "RulesAcceptance" ADD CONSTRAINT "RulesAcceptance_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Departure" ADD CONSTRAINT "Departure_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
