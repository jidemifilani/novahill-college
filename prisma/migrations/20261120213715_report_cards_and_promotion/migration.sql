-- CreateTable
CREATE TABLE "term_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "studentId" UUID NOT NULL,
    "termId" UUID NOT NULL,
    "classId" UUID NOT NULL,
    "teacherRemark" VARCHAR(600),
    "principalRemark" VARCHAR(600),
    "ratings" JSONB,
    "daysOpened" SMALLINT,
    "daysPresent" SMALLINT,
    "updatedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "term_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotion_batches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "label" VARCHAR(80) NOT NULL,
    "moves" JSONB NOT NULL,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revertedAt" TIMESTAMP(3),
    "revertedById" UUID,

    CONSTRAINT "promotion_batches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "term_reports_classId_termId_idx" ON "term_reports"("classId", "termId");

-- CreateIndex
CREATE UNIQUE INDEX "term_reports_studentId_termId_key" ON "term_reports"("studentId", "termId");

-- AddForeignKey
ALTER TABLE "term_reports" ADD CONSTRAINT "term_reports_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "term_reports" ADD CONSTRAINT "term_reports_termId_fkey" FOREIGN KEY ("termId") REFERENCES "terms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
