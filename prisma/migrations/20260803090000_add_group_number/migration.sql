-- Add an explicit group number used for natural ordering.
ALTER TABLE "Group" ADD COLUMN "groupNumber" INTEGER;

-- Best-effort backfill from existing names such as "Grupa 2" or "2 - Motylki".
UPDATE "Group"
SET "groupNumber" = ((regexp_match("name", '([0-9]+)'))[1])::INTEGER
WHERE "groupNumber" IS NULL
  AND "name" ~ '[0-9]+';

CREATE INDEX "Group_groupNumber_idx" ON "Group"("groupNumber");
