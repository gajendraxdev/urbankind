import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test("issue discovery keeps active reports first across cursor pages and filters", async (t) => {
  const f = await civicFixture(t);
  await f.db
    .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,publication_status,created_at)
    SELECT 'ordered-open-'||n,'Active issue '||n,'A community report that needs attention.','waste','medium','reported','Central','Test walkway',18.52,73.85,'/media/park.jpg','Neighbour','published','2026-01-02 00:00:00+00'::timestamptz-n*interval '0.000001 second' FROM generate_series(1,75)n`);
  await f.db
    .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,publication_status,created_at)
    SELECT 'ordered-resolved-'||n,'Resolved issue '||n,'A community report with verified completion.','waste','low','verified_resolved','Central','Test walkway',18.52,73.85,'/media/park.jpg','Neighbour','published','2026-02-01 00:00:00+00'::timestamptz+n*interval '1 second' FROM generate_series(1,15)n`);
  const read = async (query = "") => {
    const r = await f.call("GET", "/issues?state=all&limit=50" + query);
    assert.equal(r.status, 200, r.response.body);
    return r.body.data;
  };
  const first = await read();
  assert.equal(first.total, 90);
  assert.equal(first.issues.length, 50);
  assert.ok(first.issues.every((i: { status: string }) => i.status === "reported"));
  assert.match(first.nextCursor, /^issue1_/);
  const next = await read("&before=" + encodeURIComponent(first.nextCursor));
  assert.equal(next.issues.length, 40);
  assert.equal(next.nextCursor, null);
  const all = [...first.issues, ...next.issues];
  assert.equal(new Set(all.map((i) => i.slug)).size, 90);
  assert.ok(all.slice(0, 75).every((i) => i.status === "reported"));
  assert.ok(all.slice(75).every((i) => i.status === "verified_resolved"));
  assert.equal(all[0].slug, "ordered-open-1");
  assert.equal(all[74].slug, "ordered-open-75");
  assert.equal(all[75].slug, "ordered-resolved-15");
  await t.test(
    "cursor keeps its original group even if the boundary report is resolved",
    async () => {
      await f.db.execute(
        sql`UPDATE issues SET status='verified_resolved' WHERE slug='ordered-open-50'`,
      );
      const page = await read("&before=" + encodeURIComponent(first.nextCursor));
      assert.ok(page.issues.slice(0, 25).every((i: { status: string }) => i.status === "reported"));
      assert.equal(page.issues[0].slug, "ordered-open-51");
    },
  );
  await t.test("dedicated filters and old slug bookmarks still work", async () => {
    const open = (await f.call("GET", "/issues?state=open")).body.data;
    const resolved = (await f.call("GET", "/issues?state=resolved")).body.data;
    assert.equal(open.total, 74);
    assert.equal(resolved.total, 16);
    assert.ok(resolved.issues.every((i: { status: string }) => i.status === "verified_resolved"));
    assert.equal((await read("&before=ordered-open-49")).issues[0].slug, "ordered-open-51");
    assert.equal((await read("&category=roads")).total, 0);
  });
  await t.test("malformed or unsafe cursor positions return validation errors", async () => {
    for (const before of [
      "issue1_bad",
      "bad/cursor",
      "issue1_" +
        Buffer.from(
          JSON.stringify({ active: true, at: "2026-02-31T00:00:00.000000Z", id: 2 }),
        ).toString("base64url"),
      "issue1_" +
        Buffer.from(JSON.stringify({ active: true, at: "0", id: 2 })).toString("base64url"),
    ])
      assert.equal(
        (await f.call("GET", "/issues?before=" + encodeURIComponent(before))).status,
        400,
      );
  });
});
