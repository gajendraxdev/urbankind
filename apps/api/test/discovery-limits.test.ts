import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test("issue limit is validated before SQL paging and each matching record stays reachable", async (t) => {
  const f = await civicFixture(t);
  await f.db
    .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status,created_at)
    SELECT 'limit-report-'||n,'Community issue '||n,'A synthetic page-size regression.','waste','low','reported','Central','Public walkway',18.52,73.85,'pune','','Test neighbour','published',now()-n*interval '1 second' FROM generate_series(1,27)n`);
  const first = (await f.call("GET", "/issues?city=pune")).body.data;
  assert.equal(first.limit, 12);
  assert.equal(first.issues.length, 12);
  assert.equal(first.total, 27);
  assert.ok(first.nextCursor);
  const seen = new Set<string>();
  let before: string | null = null;
  do {
    const result = await f.call(
      "GET",
      `/issues?city=pune&limit=5${before ? `&before=${encodeURIComponent(before)}` : ""}`,
    );
    assert.equal(result.status, 200, result.response.body);
    const data = result.body.data;
    assert.equal(data.limit, 5);
    assert.equal(data.total, 27);
    assert.ok(data.issues.length <= 5);
    for (const issue of data.issues) {
      assert.equal(seen.has(issue.slug), false);
      seen.add(issue.slug);
    }
    before = data.nextCursor;
  } while (before);
  assert.equal(seen.size, 27);
  assert.equal((await f.call("GET", "/issues?limit=50")).body.data.issues.length, 27);
  assert.equal((await f.call("GET", "/issues?limit=1")).body.data.issues.length, 1);
  for (const limit of ["0", "-1", "51", "1.5", "no", "", "12&limit=13"])
    assert.equal((await f.call("GET", `/issues?limit=${limit}`)).status, 400);
  for (const path of ["/organisations", "/missions", "/feed", "/campaigns"])
    assert.equal((await f.call("GET", `${path}?limit=51`)).status, 400);
});

test("Home returns only preview rows while keeping full scoped totals", async (t) => {
  const f = await civicFixture(t);
  await f.db
    .execute(sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url)
    SELECT 'preview-org-'||n,'Community group '||n,'collective','Neighbours caring for public places','An isolated preview fixture','Gardens','Central','Pune','pune','' FROM generate_series(1,8)n`);
  await f.db
    .execute(sql`INSERT INTO missions(slug,org_id,title,summary,neighbourhood,address,lat,lng,starts_at,volunteer_goal,photo_url,safety,bring,city_slug,status)
    SELECT 'preview-mission-'||n,(SELECT id FROM organisations WHERE slug='preview-org-1'),'Garden event '||n,'Neighbours plan garden care.','Central','Garden entrance',18.52,73.85,CASE WHEN n<=8 THEN now()+n*interval '1 day' ELSE now()-interval '1 day' END,10,'','Follow organiser instructions.','','pune','open' FROM generate_series(1,12)n`);
  await f.db
    .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status)
    SELECT 'preview-issue-'||n,'Community issue '||n,'A synthetic Home preview regression.','waste','low','reported','Central','Public walkway',18.52,73.85,'pune','','Test neighbour','published' FROM generate_series(1,15)n`);
  const result = await f.call("GET", "/home?city=pune");
  assert.equal(result.status, 200, result.response.body);
  const data = result.body.data;
  assert.equal([data.featured, ...data.issues].filter(Boolean).length, 4);
  assert.equal(data.organisations.length, 3);
  assert.equal(data.missions.length, 4);
  assert.deepEqual(
    data.missions.map((m: { slug: string }) => m.slug),
    ["preview-mission-1", "preview-mission-2", "preview-mission-3", "preview-mission-4"],
  );
  assert.equal(data.stats.issues, 15);
  assert.equal(data.stats.organisations, 8);
});
