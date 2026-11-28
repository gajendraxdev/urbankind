import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

type HomeIssue = { slug: string; status: string; createdAt: string };
const closed = new Set(["verified_resolved", "duplicate", "rejected"]);

test("Home prioritises active reports before its limit for local, global and signed-in discovery", async (t) => {
  const f = await civicFixture(t);
  const member = await f.login("home-order@example.test");
  // Newer closed reports must not bury older active reports, including labelled seed provenance.
  await f.db
    .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status,created_at,demo)
    SELECT 'home-closed-'||n,'A newer closed report','An isolated home ordering regression.','parks','low',CASE n%3 WHEN 0 THEN 'verified_resolved' WHEN 1 THEN 'duplicate' ELSE 'rejected' END,'Central','Community garden',18.52,73.85,'pune','/media/park.jpg','Test neighbour','published',now()-n*interval '1 second',n%2=0 FROM generate_series(1,15)n`);
  await f.db
    .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status,created_at,demo)
    SELECT 'home-active-'||n,'An older active report','An isolated home ordering regression.','parks','low',CASE n WHEN 1 THEN 'reported' WHEN 2 THEN 'action_planned' ELSE 'resolution_submitted' END,'Central','Community garden',18.52,73.85,'pune','/media/park.jpg','Test neighbour','published',now()-n*interval '1 day',n=1 FROM generate_series(1,3)n`);
  await f.db
    .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status,created_at)
    VALUES('home-private','Unpublished latest report','This private report cannot appear on Home.','parks','low','reported','Central','Garden',18.52,73.85,'pune','','Test neighbour','review',now()),
      ('home-mumbai-active','An active Mumbai report','An isolated global ordering regression.','parks','low','reported','Central','Garden',19.07,72.87,'mumbai','','Test neighbour','published',now()-interval '4 hours'),
      ('home-mumbai-closed','A recent closed Mumbai report','An isolated global ordering regression.','parks','low','verified_resolved','Central','Garden',19.07,72.87,'mumbai','','Test neighbour','published',now())`);
  const snapshot = async () =>
    Array.from(await f.db.execute(sql`SELECT slug,status,demo,photo_url FROM issues ORDER BY id`));
  const before = await snapshot();
  async function home(path: string, cookie?: string) {
    const result = await f.call("GET", path, undefined, cookie);
    assert.equal(result.status, 200, result.response.body);
    const data = result.body.data;
    const items: HomeIssue[] = [data.featured, ...data.issues].filter(Boolean);
    assert.ok(items.length <= 12);
    assert.equal(new Set(items.map((i) => i.slug)).size, items.length);
    assert.equal(
      items.some((i) => i.slug === "home-private"),
      false,
    );
    let seenClosed = false;
    for (const item of items) {
      if (closed.has(item.status)) seenClosed = true;
      else assert.equal(seenClosed, false, "An active report must not follow a closed report");
    }
    return { data, items };
  }
  for (const cookie of [undefined, member]) {
    const local = await home("/home?city=pune", cookie);
    assert.equal(local.data.featured.slug, "home-active-1");
    assert.deepEqual(
      local.items.slice(0, 3).map((i) => i.slug),
      ["home-active-1", "home-active-2", "home-active-3"],
    );
    assert.equal(local.items[3].slug, "home-closed-1");
    assert.equal(local.items.length, 12);
    assert.equal(local.data.stats.issues, 18);
    const global = await home("/home?scope=everywhere", cookie);
    assert.equal(global.data.featured.slug, "home-mumbai-active");
    assert.equal(global.items.filter((i) => !closed.has(i.status)).length, 4);
  }
  assert.deepEqual(
    await snapshot(),
    before,
    "Reading Home must not rewrite seed provenance, photos or status",
  );
  await f.db
    .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status,created_at)
    SELECT 'home-delhi-closed-'||n,'A closed Delhi report','An isolated closed-only home regression.','parks','low','verified_resolved','Central','Garden',28.61,77.20,'delhi','','Test neighbour','published',now() FROM generate_series(1,3)n`);
  const allClosed = await home("/home?city=delhi");
  assert.equal(allClosed.items.length, 3);
  assert.equal(allClosed.data.featured.slug, "home-delhi-closed-3");
  const empty = await home("/home?city=chennai");
  assert.equal(empty.data.featured, null);
  assert.deepEqual(empty.items, []);
  await f.db
    .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status,created_at)
    SELECT 'home-many-active-'||n,'Another older active report','An isolated pre-limit ordering regression.','parks','low','reported','Central','Garden',18.52,73.85,'pune','','Test neighbour','published',now()-interval '10 days'-n*interval '1 second' FROM generate_series(1,13)n`);
  const busy = await home("/home?city=pune");
  assert.equal(busy.items.length, 12);
  assert.ok(
    busy.items.every((i) => !closed.has(i.status)),
    "The limit must be applied after prioritising active reports",
  );
});
