-- AlterTable
ALTER TABLE "Group" ADD COLUMN     "closeTime" TEXT NOT NULL DEFAULT '16:30',
ADD COLUMN     "facilityId" TEXT,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "openTime" TEXT NOT NULL DEFAULT '06:30';

-- CreateIndex
CREATE INDEX "Group_facilityId_idx" ON "Group"("facilityId");

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
