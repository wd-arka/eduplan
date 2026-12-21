-- Fill missing group numbers from the existing room field, e.g. "Grupa 2".
-- The previous migration only tried to read a number from the group name,
-- while existing EduPlan data stores it in the room field.
UPDATE "Group"
SET "groupNumber" = ((regexp_match("room", '([0-9]+)'))[1])::INTEGER
WHERE "groupNumber" IS NULL
  AND "room" IS NOT NULL
  AND "room" ~ '[0-9]+';
