-- Dyżury otwarcia/zamknięcia i dzienne godziny pracy grup
CREATE TABLE "FacilityDutyDay" (
  "id" TEXT NOT NULL,
  "facilityId" TEXT NOT NULL,
  "dayOfWeek" INTEGER NOT NULL,
  "openTime" TEXT NOT NULL DEFAULT '06:30',
  "closeTime" TEXT NOT NULL DEFAULT '16:30',
  "morningDutyGroupId" TEXT,
  "afternoonDutyGroupId" TEXT,
  "minMorningStaff" INTEGER NOT NULL DEFAULT 1,
  "minAfternoonStaff" INTEGER NOT NULL DEFAULT 1,
  "maxChildrenPerTeacher" INTEGER NOT NULL DEFAULT 25,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FacilityDutyDay_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "GroupDutyDay" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "dayOfWeek" INTEGER NOT NULL,
  "ownOpenTime" TEXT NOT NULL,
  "ownCloseTime" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GroupDutyDay_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FacilityDutyDay_facilityId_dayOfWeek_key" ON "FacilityDutyDay"("facilityId", "dayOfWeek");
CREATE INDEX "FacilityDutyDay_facilityId_idx" ON "FacilityDutyDay"("facilityId");
CREATE UNIQUE INDEX "GroupDutyDay_groupId_dayOfWeek_key" ON "GroupDutyDay"("groupId", "dayOfWeek");
CREATE INDEX "GroupDutyDay_groupId_idx" ON "GroupDutyDay"("groupId");
ALTER TABLE "FacilityDutyDay" ADD CONSTRAINT "FacilityDutyDay_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FacilityDutyDay" ADD CONSTRAINT "FacilityDutyDay_morningDutyGroupId_fkey" FOREIGN KEY ("morningDutyGroupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FacilityDutyDay" ADD CONSTRAINT "FacilityDutyDay_afternoonDutyGroupId_fkey" FOREIGN KEY ("afternoonDutyGroupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GroupDutyDay" ADD CONSTRAINT "GroupDutyDay_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Start with current group hours for every weekday.
INSERT INTO "GroupDutyDay" ("id", "groupId", "dayOfWeek", "ownOpenTime", "ownCloseTime", "createdAt", "updatedAt")
SELECT md5(random()::text || clock_timestamp()::text || g."id" || d::text), g."id", d, g."openTime", g."closeTime", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Group" g CROSS JOIN generate_series(1,5) d;

-- Start facility day configuration from earliest/latest existing group hours.
INSERT INTO "FacilityDutyDay" ("id", "facilityId", "dayOfWeek", "openTime", "closeTime", "morningDutyGroupId", "afternoonDutyGroupId", "minMorningStaff", "minAfternoonStaff", "maxChildrenPerTeacher", "createdAt", "updatedAt")
SELECT md5(random()::text || clock_timestamp()::text || f."id" || d::text), f."id", d,
       COALESCE((SELECT MIN(g."openTime") FROM "Group" g WHERE g."facilityId"=f."id" AND g."isActive"=true), '06:30'),
       COALESCE((SELECT MAX(g."closeTime") FROM "Group" g WHERE g."facilityId"=f."id" AND g."isActive"=true), '16:30'),
       (SELECT g."id" FROM "Group" g WHERE g."facilityId"=f."id" AND g."isActive"=true ORDER BY g."groupNumber" NULLS LAST, g."name" LIMIT 1),
       (SELECT g."id" FROM "Group" g WHERE g."facilityId"=f."id" AND g."isActive"=true ORDER BY g."groupNumber" DESC NULLS LAST, g."name" DESC LIMIT 1),
       1,1,25,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
FROM "Facility" f CROSS JOIN generate_series(1,5) d;
