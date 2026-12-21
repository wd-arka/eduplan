/*
  Warnings:

  - Added the required column `facilityId` to the `Teacher` table without a default value. This is not possible if the table is not empty.
  - Added the required column `schoolYearId` to the `Teacher` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Teacher" ADD COLUMN     "email" TEXT,
ADD COLUMN     "employmentFraction" DOUBLE PRECISION NOT NULL DEFAULT 1,
ADD COLUMN     "facilityId" TEXT NOT NULL,
ADD COLUMN     "pensumHours" DOUBLE PRECISION NOT NULL DEFAULT 25,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "schoolYearId" TEXT NOT NULL,
ADD COLUMN     "weeklyHours" DOUBLE PRECISION NOT NULL DEFAULT 40;

-- CreateIndex
CREATE INDEX "Teacher_schoolYearId_idx" ON "Teacher"("schoolYearId");

-- CreateIndex
CREATE INDEX "Teacher_facilityId_idx" ON "Teacher"("facilityId");

-- AddForeignKey
ALTER TABLE "Teacher" ADD CONSTRAINT "Teacher_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Teacher" ADD CONSTRAINT "Teacher_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
