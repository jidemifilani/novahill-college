-- CreateEnum
CREATE TYPE "NotifyChannel" AS ENUM ('WHATSAPP', 'SMS', 'EMAIL');

-- AlterEnum
ALTER TYPE "SessionScope" ADD VALUE 'PARENT';

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "guardianId" UUID;

-- CreateTable
CREATE TABLE "guardians" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "firstName" VARCHAR(80) NOT NULL,
    "lastName" VARCHAR(80) NOT NULL,
    "phone" VARCHAR(32),
    "preferredChannel" "NotifyChannel" NOT NULL DEFAULT 'WHATSAPP',
    "passwordHash" VARCHAR(255),
    "status" "UserStatus" NOT NULL DEFAULT 'INVITED',
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "guardians_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guardian_students" (
    "guardianId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "relationship" VARCHAR(40) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guardian_students_pkey" PRIMARY KEY ("guardianId","studentId")
);

-- CreateTable
CREATE TABLE "guardian_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "guardianId" UUID NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "purpose" VARCHAR(16) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guardian_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "channel" "NotifyChannel" NOT NULL,
    "recipient" VARCHAR(255) NOT NULL,
    "template" VARCHAR(48) NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "subjectType" VARCHAR(32),
    "subjectId" VARCHAR(64),
    "providerId" VARCHAR(160),
    "error" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "guardians_email_key" ON "guardians"("email");

-- CreateIndex
CREATE INDEX "guardians_deletedAt_idx" ON "guardians"("deletedAt");

-- CreateIndex
CREATE INDEX "guardian_students_studentId_idx" ON "guardian_students"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "guardian_tokens_tokenHash_key" ON "guardian_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "guardian_tokens_guardianId_idx" ON "guardian_tokens"("guardianId");

-- CreateIndex
CREATE INDEX "notification_logs_createdAt_idx" ON "notification_logs"("createdAt");

-- CreateIndex
CREATE INDEX "notification_logs_subjectType_subjectId_idx" ON "notification_logs"("subjectType", "subjectId");

-- CreateIndex
CREATE INDEX "notification_logs_status_createdAt_idx" ON "notification_logs"("status", "createdAt");

-- CreateIndex
CREATE INDEX "sessions_guardianId_idx" ON "sessions"("guardianId");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardians"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_students" ADD CONSTRAINT "guardian_students_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardians"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_students" ADD CONSTRAINT "guardian_students_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_tokens" ADD CONSTRAINT "guardian_tokens_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardians"("id") ON DELETE CASCADE ON UPDATE CASCADE;
