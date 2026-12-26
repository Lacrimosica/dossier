-- 1.11.0 kept a skill's group as a name on the skill (20261030193609_skill_group).
-- Groups are rows of their own since 20261104162346_skill_groups, so each name
-- becomes a group, in the order of its first skill, and the column goes.
WITH "named" AS (
    SELECT btrim("group") AS "name", min("sort") AS "first"
    FROM "Skill"
    WHERE btrim("group") <> '' AND "groupId" IS NULL
    GROUP BY btrim("group")
)
INSERT INTO "SkillGroup" ("id", "name", "sort", "updatedAt")
SELECT
    'skill-group-' || md5("name"),
    "name",
    (SELECT coalesce(max("sort"), -1) FROM "SkillGroup") + (row_number() OVER (ORDER BY "first", "name"))::int,
    CURRENT_TIMESTAMP
FROM "named";

UPDATE "Skill"
SET "groupId" = 'skill-group-' || md5(btrim("group"))
WHERE btrim("group") <> '' AND "groupId" IS NULL;

-- 1.11.0 always printed a line per group. Tailored resumes have a switch for
-- it now, so it's on for the applications that were made with groups.
UPDATE "Application"
SET "skillCategories" = true
WHERE EXISTS (SELECT 1 FROM "Skill" WHERE btrim("group") <> '');

-- AlterTable
ALTER TABLE "Skill" DROP COLUMN "group";
