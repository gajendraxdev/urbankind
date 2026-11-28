import assert from "node:assert/strict";
import test from "node:test";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test("pending organisation reviews remain reachable beyond newer reviewed organisations", async (t) => {
  const f = await civicFixture(t);
  const admin = await f.login("profile-admin@example.test");
  const member = await f.login("review-member@example.test");
  await f.db
    .execute(sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url,verification_status,registration_number,verification_note)
    SELECT 'pending-review-'||n,'Pending organisation '||n,'collective','Community work','Community organisation review evidence','Public spaces','Central','Pune','pune','','pending','REG-'||n,'Independent registration evidence for this organisation.' FROM generate_series(1,45)n`);
  await f.db
    .execute(sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url,verification_status,verified)
    SELECT 'newer-reviewed-'||n,'Newer reviewed organisation '||n,'collective','Community work','A newer reviewed organisation','Public spaces','Central','Pune','pune','','verified',true FROM generate_series(1,105)n`);
  await f.db
    .execute(sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url,verification_status,demo)
    VALUES ('demo-pending','Demo organisation','collective','Demo work','Demo application','Public spaces','Central','Pune','pune','','pending',true),
    ('authority-pending','Public authority','government','Public work','Authority application','Public spaces','Central','Pune','pune','','pending',false)`);

  await t.test("requires administrator access and validates cursor/page size", async () => {
    assert.equal((await f.call("GET", "/admin/organisation-reviews")).status, 401);
    assert.equal(
      (await f.call("GET", "/admin/organisation-reviews", undefined, member)).status,
      403,
    );
    for (const suffix of ["?after=-1", "?after=invalid", "?limit=0", "?limit=51"])
      assert.equal(
        (await f.call("GET", `/admin/organisation-reviews${suffix}`, undefined, admin)).status,
        400,
      );
  });
  await t.test("filters before limiting, with stable cursor pages and no duplicates", async () => {
    const first = await f.call("GET", "/admin/organisation-reviews", undefined, admin);
    assert.equal(first.status, 200, first.response.body);
    assert.equal(first.body.data.total, 46);
    assert.equal(first.body.data.organisations.length, 20);
    assert.equal(first.body.data.organisations[0].slug, "pending-review-1");
    assert.match(String(first.response.headers["cache-control"]), /private.*no-store/);
    const slugs = first.body.data.organisations.map((row: { slug: string }) => row.slug);
    // Recording a decision between page requests must not shift the next page.
    const reviewed = first.body.data.organisations[0];
    const decision = await f.call(
      "POST",
      `/admin/organisations/${reviewed.slug}/review`,
      {
        decision: "verified",
        note: "Registration independently checked in the fixture.",
        expectedRevision: reviewed.review_revision,
      },
      admin,
    );
    assert.equal(decision.status, 200, decision.response.body);
    let cursor = first.body.data.nextCursor;
    const sizes: number[] = [];
    while (cursor != null) {
      const next = await f.call(
        "GET",
        `/admin/organisation-reviews?after=${cursor}`,
        undefined,
        admin,
      );
      assert.equal(next.status, 200, next.response.body);
      assert.equal(next.body.data.total, 45);
      sizes.push(next.body.data.organisations.length);
      slugs.push(...next.body.data.organisations.map((row: { slug: string }) => row.slug));
      cursor = next.body.data.nextCursor;
    }
    assert.deepEqual(sizes, [20, 6]);
    assert.equal(new Set(slugs).size, 46);
    assert.ok(slugs.includes("pending-review-45"));
    assert.ok(
      slugs.every((slug: string) => slug.startsWith("pending-review-") || slug === "demo-pending"),
    );
    const legacy = (await f.call("GET", "/admin", undefined, admin)).body.data.organisations;
    assert.equal(legacy.length, 45);
    assert.ok(
      legacy.every((row: { verification_status: string }) => row.verification_status === "pending"),
    );
  });
  await t.test(
    "home selections are bounded, deterministic and keep full aggregate totals",
    async () => {
      await f.db
        .execute(sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url,verification_status,verified)
      SELECT 'mumbai-reviewed-'||n,'Mumbai organisation '||n,'collective','Community work','An organisation in another community','Public spaces','Central','Mumbai','mumbai','','verified',true FROM generate_series(1,8)n`);
      const read = async (suffix: string) => {
        const response = await f.call("GET", `/home${suffix}`);
        assert.equal(response.status, 200, response.response.body);
        return response.body.data;
      };
      const all = await read("?scope=everywhere");
      assert.equal(all.organisations.length, 3);
      assert.equal(all.stats.organisations, 160);
      assert.deepEqual(
        all.organisations.map((row: { slug: string }) => row.slug),
        (await read("?scope=everywhere")).organisations.map((row: { slug: string }) => row.slug),
      );
      const local = await read("?city=mumbai");
      assert.equal(local.organisations.length, 3);
      assert.equal(local.stats.organisations, 8);
      assert.ok(
        local.organisations.every((row: { citySlug: string }) => row.citySlug === "mumbai"),
      );
    },
  );
});
