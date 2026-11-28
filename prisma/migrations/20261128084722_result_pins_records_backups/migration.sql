-- CreateEnum
CREATE TYPE "ResultPinSource" AS ENUM ('PURCHASED', 'ISSUED');

-- CreateEnum
CREATE TYPE "BackupKind" AS ENUM ('WEEKLY', 'TERMLY', 'SESSION', 'MANUAL');

-- AlterEnum
ALTER TYPE "PaymentPurpose" ADD VALUE 'RESULT_PIN';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "studentId" UUID,
ADD COLUMN     "termId" UUID;

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "bloodGroup" VARCHAR(4),
ADD COLUMN     "genotype" VARCHAR(4),
ADD COLUMN     "leavingNote" VARCHAR(300),
ADD COLUMN     "leftOn" DATE,
ADD COLUMN     "lga" VARCHAR(80),
ADD COLUMN     "medicalNotes" VARCHAR(600),
ADD COLUMN     "photoFileId" UUID,
ADD COLUMN     "previousSchool" VARCHAR(160),
ADD COLUMN     "religion" VARCHAR(40),
ADD COLUMN     "stateOfOrigin" VARCHAR(40);

-- CreateTable
CREATE TABLE "result_pins" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "serial" VARCHAR(24) NOT NULL,
    "pinHash" VARCHAR(64) NOT NULL,
    "pinSealed" VARCHAR(200) NOT NULL,
    "studentId" UUID NOT NULL,
    "termId" UUID NOT NULL,
    "paymentId" UUID,
    "source" "ResultPinSource" NOT NULL,
    "maxUses" SMALLINT NOT NULL,
    "useCount" SMALLINT NOT NULL DEFAULT 0,
    "firstUsedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "issuedById" UUID,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "result_pins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_class_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "studentId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "classId" UUID,
    "classLabel" VARCHAR(64) NOT NULL,
    "status" "StudentStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_class_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "backups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" "BackupKind" NOT NULL,
    "periodKey" VARCHAR(64),
    "label" VARCHAR(120) NOT NULL,
    "fileName" VARCHAR(160) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "counts" JSONB NOT NULL,
    "data" BYTEA NOT NULL,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "backups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "result_pins_serial_key" ON "result_pins"("serial");

-- CreateIndex
CREATE UNIQUE INDEX "result_pins_pinHash_key" ON "result_pins"("pinHash");

-- CreateIndex
CREATE UNIQUE INDEX "result_pins_paymentId_key" ON "result_pins"("paymentId");

-- CreateIndex
CREATE INDEX "result_pins_studentId_termId_idx" ON "result_pins"("studentId", "termId");

-- CreateIndex
CREATE INDEX "student_class_history_sessionId_classId_idx" ON "student_class_history"("sessionId", "classId");

-- CreateIndex
CREATE UNIQUE INDEX "student_class_history_studentId_sessionId_key" ON "student_class_history"("studentId", "sessionId");

-- CreateIndex
CREATE INDEX "backups_createdAt_idx" ON "backups"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "backups_kind_periodKey_key" ON "backups"("kind", "periodKey");

-- CreateIndex
CREATE INDEX "payments_studentId_termId_idx" ON "payments"("studentId", "termId");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_termId_fkey" FOREIGN KEY ("termId") REFERENCES "terms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_pins" ADD CONSTRAINT "result_pins_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_pins" ADD CONSTRAINT "result_pins_termId_fkey" FOREIGN KEY ("termId") REFERENCES "terms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_pins" ADD CONSTRAINT "result_pins_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_class_history" ADD CONSTRAINT "student_class_history_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_class_history" ADD CONSTRAINT "student_class_history_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
