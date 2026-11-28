import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test("organisation histories have independent SQL cursors, totals and publication boundaries", async (t) => {
  const f = await civicFixture(t);
  const [org] = await f.db.execute(
    sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url) VALUES('paged-org','Paged organisation','collective','Synthetic organisation','Review only','Gardens','Central','Mumbai','mumbai','') RETURNING id`,
  );
  const id = Number(org.id);
  await f.db
    .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status,org_id,created_at)
    SELECT 'org-issue-'||n,'Synthetic issue '||n,'Review only','waste','low',CASE WHEN n=1 THEN 'verified_resolved' ELSE 'reported' END,'Central','Public street',19.1,72.8,'mumbai','','Neighbour',CASE WHEN n=41 THEN 'review' ELSE 'published' END,${id},now()-n*interval '1 second' FROM generate_series(1,41)n`);
  await f.db
    .execute(sql`INSERT INTO missions(slug,org_id,title,summary,neighbourhood,address,lat,lng,starts_at,volunteer_goal,photo_url,safety,bring,city_slug,status)
    SELECT 'org-mission-'||n,${id},'Synthetic mission '||n,'Review only','Central','Public street',19.1,72.8,now()+n*interval '1 day',10,'','Follow instructions','','mumbai','open' FROM generate_series(1,40)n`);
  const detail = await f.call("GET", "/organisations/paged-org?limit=5");
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.issues.length, 5);
  assert.equal(detail.body.data.missions.length, 5);
  assert.deepEqual(
    detail.body.data.missions.map((m: { slug: string }) => m.slug),
    Array.from({ length: 5 }, (_, i) => `org-mission-${i + 1}`),
  );
  assert.equal(detail.body.data.pagination.issues.total, 40);
  assert.equal(detail.body.data.pagination.missions.total, 40);
  assert.ok(detail.body.data.pagination.issues.nextCursor);
  assert.ok(detail.body.data.pagination.missions.nextCursor);
  const initial = await f.call("GET", "/organisations/paged-org");
  assert.equal(initial.body.data.issues.length, 12);
  for (const kind of ["issues", "missions"]) {
    let before: string | number | null = null;
    const seen = new Set<string>();
    do {
      const page = await f.call(
        "GET",
        `/organisations/paged-org/${kind}?limit=7${before === null ? "" : `&before=${encodeURIComponent(before)}`}`,
      );
      assert.equal(page.status, 200, page.response.body);
      const data = page.body.data;
      assert.equal(data.total, 40);
      assert.ok(data[kind].length <= 7);
      for (const item of data[kind]) {
        assert.equal(seen.has(item.slug), false);
        seen.add(item.slug);
      }
      before = data.nextCursor;
    } while (before !== null);
    assert.equal(seen.size, 40);
    if (kind === "issues")
      assert.equal([...seen].at(-1), "org-issue-1", "Open issues stay above the resolution.");
    assert.equal((await f.call("GET", `/organisations/missing/${kind}`)).status, 404);
    for (const value of ["0", "51", "bad"])
      assert.equal(
        (await f.call("GET", `/organisations/paged-org/${kind}?limit=${value}`)).status,
        400,
      );
  }
  assert.equal(
    (await f.call("GET", "/organisations/paged-org/issues?before=bad_cursor")).status,
    400,
  );
  assert.equal((await f.call("GET", "/organisations/paged-org/missions?before=-1")).status, 400);
  assert.equal((await f.call("GET", "/organisations/paged-org?limit=51")).status, 400);
});
