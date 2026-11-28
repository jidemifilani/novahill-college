-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('FULL_TIME', 'PART_TIME', 'CONTRACT');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "JobApplicationStatus" AS ENUM ('NEW', 'SHORTLISTED', 'INTERVIEW', 'OFFERED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "AlumniStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ConcernStatus" AS ENUM ('NEW', 'ACKNOWLEDGED', 'IN_PROGRESS', 'CLOSED');

-- CreateEnum
CREATE TYPE "ReporterRole" AS ENUM ('PARENT', 'STUDENT', 'STAFF', 'OTHER');

-- CreateTable
CREATE TABLE "job_postings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(120) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "department" VARCHAR(80) NOT NULL,
    "type" "JobType" NOT NULL,
    "summary" VARCHAR(300) NOT NULL,
    "description" TEXT NOT NULL,
    "requirements" TEXT NOT NULL,
    "salaryNote" VARCHAR(160),
    "closesOn" DATE,
    "status" "JobStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "job_postings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_applications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" VARCHAR(24) NOT NULL,
    "jobId" UUID NOT NULL,
    "firstName" VARCHAR(80) NOT NULL,
    "lastName" VARCHAR(80) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "qualification" VARCHAR(200) NOT NULL,
    "experienceYears" SMALLINT NOT NULL,
    "coverNote" TEXT NOT NULL,
    "cvFileId" UUID,
    "status" "JobApplicationStatus" NOT NULL DEFAULT 'NEW',
    "staffNotes" VARCHAR(2000),
    "ipAddress" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alumni_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "firstName" VARCHAR(80) NOT NULL,
    "lastName" VARCHAR(80) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(32),
    "graduationYear" SMALLINT NOT NULL,
    "lastClass" VARCHAR(64),
    "occupation" VARCHAR(120),
    "city" VARCHAR(80),
    "story" VARCHAR(1500),
    "storyConsent" BOOLEAN NOT NULL DEFAULT false,
    "storyPublished" BOOLEAN NOT NULL DEFAULT false,
    "offers" VARCHAR(40)[],
    "contactConsent" BOOLEAN NOT NULL DEFAULT false,
    "status" "AlumniStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "ipAddress" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alumni_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "safeguarding_concerns" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" VARCHAR(24) NOT NULL,
    "reporterRole" "ReporterRole" NOT NULL,
    "anonymous" BOOLEAN NOT NULL,
    "reporterName" VARCHAR(160),
    "reporterContact" VARCHAR(255),
    "aboutName" VARCHAR(160),
    "concern" TEXT NOT NULL,
    "urgent" BOOLEAN NOT NULL DEFAULT false,
    "status" "ConcernStatus" NOT NULL DEFAULT 'NEW',
    "handledById" UUID,
    "actionNotes" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "safeguarding_concerns_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "job_postings_slug_key" ON "job_postings"("slug");

-- CreateIndex
CREATE INDEX "job_postings_status_closesOn_idx" ON "job_postings"("status", "closesOn");

-- CreateIndex
CREATE UNIQUE INDEX "job_applications_reference_key" ON "job_applications"("reference");

-- CreateIndex
CREATE INDEX "job_applications_jobId_status_idx" ON "job_applications"("jobId", "status");

-- CreateIndex
CREATE INDEX "job_applications_createdAt_idx" ON "job_applications"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "alumni_profiles_email_key" ON "alumni_profiles"("email");

-- CreateIndex
CREATE INDEX "alumni_profiles_status_graduationYear_idx" ON "alumni_profiles"("status", "graduationYear");

-- CreateIndex
CREATE UNIQUE INDEX "safeguarding_concerns_reference_key" ON "safeguarding_concerns"("reference");

-- CreateIndex
CREATE INDEX "safeguarding_concerns_status_createdAt_idx" ON "safeguarding_concerns"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "job_postings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
