-- AlterTable
ALTER TABLE "students" ADD COLUMN     "busStopId" UUID;

-- CreateTable
CREATE TABLE "bus_routes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(16) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "morningDeparts" VARCHAR(5) NOT NULL,
    "afternoonDeparts" VARCHAR(5) NOT NULL,
    "feePerTermKobo" INTEGER NOT NULL,
    "seats" SMALLINT NOT NULL,
    "driverName" VARCHAR(120),
    "driverPhone" VARCHAR(32),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bus_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bus_stops" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "routeId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "landmark" VARCHAR(200),
    "pickupTime" VARCHAR(5) NOT NULL,
    "dropoffTime" VARCHAR(5) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "bus_stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pickup_contacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "studentId" UUID NOT NULL,
    "fullName" VARCHAR(160) NOT NULL,
    "relationship" VARCHAR(60) NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "photoFileId" UUID,
    "idNote" VARCHAR(160),
    "validUntil" DATE,
    "addedByGuardianId" UUID,
    "addedByUserId" UUID,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pickup_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clubs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(600) NOT NULL,
    "meetingDay" VARCHAR(20) NOT NULL,
    "meetingTime" VARCHAR(40) NOT NULL,
    "venue" VARCHAR(80),
    "patronName" VARCHAR(120),
    "levels" "ClassLevel"[],
    "capacity" SMALLINT,
    "isOpen" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clubs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "club_memberships" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clubId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "club_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bus_routes_code_key" ON "bus_routes"("code");

-- CreateIndex
CREATE INDEX "bus_stops_routeId_sortOrder_idx" ON "bus_stops"("routeId", "sortOrder");

-- CreateIndex
CREATE INDEX "pickup_contacts_studentId_idx" ON "pickup_contacts"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "clubs_name_key" ON "clubs"("name");

-- CreateIndex
CREATE INDEX "club_memberships_studentId_idx" ON "club_memberships"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "club_memberships_clubId_studentId_key" ON "club_memberships"("clubId", "studentId");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_busStopId_fkey" FOREIGN KEY ("busStopId") REFERENCES "bus_stops"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bus_stops" ADD CONSTRAINT "bus_stops_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "bus_routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_contacts" ADD CONSTRAINT "pickup_contacts_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "clubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
