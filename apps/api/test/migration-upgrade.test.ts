import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test("review migrations preserve existing identity, verification history and civic images", async (context) => {
  const { db } = await civicFixture(context, { throughMigration: 5 });
  const key = `reports/${"a".repeat(32)}.jpg`;
  await db.execute(
    sql`INSERT INTO profiles(user_id,display_name) VALUES('legacy@example.test','Legacy neighbour')`,
  );
  const [original] = await db.execute(
    sql`SELECT public_id FROM profiles WHERE user_id='legacy@example.test'`,
  );
  await db.execute(
    sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url) VALUES('legacy-collective','Legacy collective','collective','A pre-existing community organisation.','Existing organisation evidence must survive the schema upgrade.','Gardens','Central','Pune','pune','')`,
  );
  await db.execute(
    sql`INSERT INTO media(key,owner_id,mime,size,provider) VALUES(${key},'legacy@example.test','image/jpeg',100,'local')`,
  );
  const [issue] = await db.execute(
    sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name) VALUES('legacy-report','Existing report','An existing report with a previously verified resolution.','parks','medium','verified_resolved','Central','Garden entrance',18.52,73.85,${key},'Legacy neighbour') RETURNING id`,
  );
  await db.execute(
    sql`INSERT INTO resolution_verifications(issue_id,user_id,note) VALUES(${Number(issue.id)},'verifier@example.test','A verification recorded before the upgrade.')`,
  );
  const [schema] = await db.execute(sql`SELECT current_schema() AS name`);
  await db.execute(
    sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,analysis) SELECT 'legacy-irrelevant',title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,'{"relevant":false}'::jsonb FROM issues WHERE id=${Number(issue.id)}`,
  );
  assert.match(String(schema.name), /^uk_test_[a-f0-9]{16}$/);
  const folder = fileURLToPath(new URL("../../../packages/db/drizzle/", import.meta.url));
  for (const name of (await readdir(folder))
    .filter((file) => file.endsWith(".sql") && Number.parseInt(file, 10) > 5)
    .sort())
    for (const statement of (await readFile(path.join(folder, name), "utf8")).split(
      "--> statement-breakpoint",
    ))
      if (statement.trim())
        await db.execute(sql.raw(statement.replaceAll('"public".', `"${schema.name}".`)));
  const [upgraded] = await db.execute(
    sql`SELECT public_id,visibility,revision FROM profiles WHERE user_id='legacy@example.test'`,
  );
  assert.equal(upgraded.public_id, original.public_id);
  assert.equal(upgraded.visibility, "private");
  assert.equal(upgraded.revision, 1);
  const [organisation] = await db.execute(
    sql`SELECT profile_revision,review_revision FROM organisations WHERE slug='legacy-collective'`,
  );
  assert.equal(organisation.profile_revision, 1);
  assert.equal(organisation.review_revision, 0);
  const publications = await db.execute(
    sql`SELECT slug,publication_status FROM issues ORDER BY slug`,
  );
  assert.deepEqual(
    publications.map((row) => [row.slug, row.publication_status]),
    [
      ["legacy-irrelevant", "review"],
      ["legacy-report", "published"],
    ],
  );
  const [image] = await db.execute(
    sql`SELECT retained,deleting,cleanup_after,variant_version FROM media WHERE key=${key}`,
  );
  assert.equal(image.retained, true);
  assert.equal(image.deleting, false);
  assert.ok(image.cleanup_after);
  assert.equal(
    image.variant_version,
    0,
    "Legacy media stays readable before an explicit backfill.",
  );
  await db.execute(
    sql`INSERT INTO resolution_verifications(issue_id,user_id,round,note) VALUES(${Number(issue.id)},'verifier@example.test',2,'A second independent verification after reopening.')`,
  );
  const rounds = await db.execute(sql`SELECT round FROM resolution_verifications ORDER BY round`);
  assert.deepEqual(
    rounds.map((row) => row.round),
    [1, 2],
  );
});
