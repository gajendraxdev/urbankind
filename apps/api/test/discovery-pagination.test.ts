import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test("upcoming missions cannot be buried by newer archive records and both lists page independently", async (t) => {
  const f = await civicFixture(t);
  await f.db.execute(
    sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url) VALUES ('mission-order-org','Mission order collective','collective','Neighbours caring for gardens','A disposable garden collective','Gardens','Central','Pune','pune','')`,
  );
  await f.db.execute(
    sql`INSERT INTO missions(slug,org_id,title,summary,neighbourhood,address,lat,lng,starts_at,volunteer_goal,photo_url,safety,bring,city_slug,status) SELECT 'ordered-mission-'||n,(SELECT id FROM organisations WHERE slug='mission-order-org'),'Community garden morning','Neighbours care for our public garden.','Central','Garden entrance',18.52,73.85,CASE WHEN n=1 THEN now()+interval '1 day' ELSE now()-interval '1 day' END,10,'','Follow the organiser.','','pune',CASE WHEN n=1 THEN 'open' ELSE 'completed' END FROM generate_series(1,66)n`,
  );
  const active = await f.call("GET", "/missions?scope=everywhere&view=upcoming");
  assert.equal(active.status, 200, active.response.body);
  assert.deepEqual(
    active.body.data.missions.map((m: { slug: string }) => m.slug),
    ["ordered-mission-1"],
  );
  assert.equal(active.body.data.total, 1);
  assert.equal(active.body.data.nextCursor, null);
  const seen = new Set<string>();
  let cursor: number | null = null;
  do {
    const r = await f.call(
      "GET",
      `/missions?scope=everywhere&view=archive${cursor ? `&before=${cursor}` : ""}`,
    );
    assert.equal(r.status, 200, r.response.body);
    assert.equal(r.body.data.total, 65);
    assert.ok(r.body.data.missions.length <= 12);
    for (const m of r.body.data.missions) {
      assert.notEqual(m.slug, "ordered-mission-1");
      seen.add(m.slug);
    }
    cursor = r.body.data.nextCursor;
  } while (cursor);
  assert.equal(seen.size, 65);
  await f.db.execute(sql`UPDATE missions SET status='cancelled' WHERE slug='ordered-mission-1'`);
  assert.equal((await f.call("GET", "/missions?view=upcoming")).body.data.total, 0);
  assert.equal((await f.call("GET", "/missions?view=archive")).body.data.total, 66);
  assert.equal((await f.call("GET", "/missions?view=invalid")).status, 400);
});
test("discovery and personal history stay bounded and every older record remains reachable", async (t) => {
  const f = await civicFixture(t),
    user = await f.login("history@example.test");
  await f.db.execute(
    sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url) SELECT 'paged-org-'||n,'Community group '||n,'collective','A neighbourhood group','Neighbours caring for shared spaces','Gardens','Central','Pune','pune','' FROM generate_series(1,65)n`,
  );
  const first = await f.call("GET", "/organisations?limit=30&scope=everywhere");
  assert.equal(first.body.data.organisations.length, 30);
  assert.equal(first.body.data.total, 65);
  let before = first.body.data.nextCursor;
  const all = first.body.data.organisations.map((o: { slug: string }) => o.slug);
  while (before) {
    const r = await f.call("GET", `/organisations?scope=everywhere&before=${before}`);
    all.push(...r.body.data.organisations.map((o: { slug: string }) => o.slug));
    before = r.body.data.nextCursor;
  }
  assert.equal(new Set(all).size, 65);
  await f.db.execute(
    sql`INSERT INTO missions(slug,org_id,title,summary,neighbourhood,address,lat,lng,starts_at,volunteer_goal,photo_url,safety,bring,city_slug) SELECT 'paged-mission-'||n,(SELECT id FROM organisations WHERE slug='paged-org-1'),'Community garden mission','Neighbours help care for our public garden.','Central','Garden entrance',18.52,73.85,now()+interval '1 day',10,'','Follow organiser instructions.','','pune' FROM generate_series(1,65)n`,
  );
  await f.db.execute(
    sql`INSERT INTO posts(org_id,author_id,body,city_slug) SELECT (SELECT id FROM organisations WHERE slug='paged-org-1'),'history@example.test','A community update from the garden.','pune' FROM generate_series(1,65)n`,
  );
  for (const [route, field] of [
    ["missions", "missions"],
    ["feed", "posts"],
  ]) {
    let cursor: number | null = null;
    const ids = new Set();
    let batches = 0;
    do {
      const r = await f.call(
        "GET",
        `/${route}?scope=everywhere${cursor ? `&before=${cursor}` : ""}`,
      );
      assert.equal(r.status, 200, r.response.body);
      assert.ok(r.body.data[field].length <= 12);
      assert.equal(r.body.data.total, 65);
      for (const item of r.body.data[field]) ids.add(item.slug ?? item.id);
      cursor = r.body.data.nextCursor;
      batches++;
    } while (cursor);
    assert.equal(ids.size, 65);
    assert.equal(batches, 6);
  }
  await f.db.execute(
    sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,reporter_id,publication_status) SELECT 'history-report-'||n,'My report','A private report for testing my own history.','parks','low','reported','Central','Garden entrance',18.52,73.85,'','Neighbour','history@example.test','review' FROM generate_series(1,105)n`,
  );
  const initial = await f.call("GET", "/activity", undefined, user);
  assert.equal(initial.body.data.reports.length, 12);
  assert.equal(initial.body.data.totals.reports, 105);
  let cursor = initial.body.data.cursors.reports;
  const reports = new Set(initial.body.data.reports.map((i: { slug: string }) => i.slug));
  while (cursor) {
    const r = await f.call("GET", `/activity/reports?before=${cursor}`, undefined, user);
    for (const i of r.body.data.reports) reports.add(i.slug);
    cursor = r.body.data.nextCursor;
  }
  assert.equal(reports.size, 105);
  assert.equal((await f.call("GET", "/activity/reports")).status, 401);
  assert.equal((await f.call("GET", "/missions?limit=1000")).status, 400);
});
