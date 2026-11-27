-- Repair only reports owned by the versioned demo dataset. Preserve their IDs,
-- coordinates, public URLs and history; ordinary reports are never modified.
UPDATE "issues" AS i
SET "city_slug" = c."slug"
FROM "cities" AS c
WHERE i."demo" = true
  AND c."slug" IN ('pune', 'mumbai', 'bengaluru', 'delhi', 'hyderabad', 'chennai')
  AND i."slug" IN (
    'uk-demo-v1-' || c."slug" || '-report-1',
    'uk-demo-v1-' || c."slug" || '-report-2'
  )
  AND i."city_slug" IS DISTINCT FROM c."slug"
  AND EXISTS (
    SELECT 1 FROM "platform_settings"
    WHERE "key" = 'demo_data' AND "value"->>'version' = '1'
  );
