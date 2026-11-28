import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { seedDemoData } from "../src/services/demo-seed.ts";
import { seedDemoExpansion } from "../src/services/demo-expansion.ts";
import { seedDemoShowcase } from "../src/services/demo-showcase.ts";
import { showcaseCounts, showcaseNamespace } from "../src/services/showcase-plan.ts";
import { showcaseIssueCounts } from "../src/services/showcase-issue-blueprints.ts";

test(
  "larger showcase is atomic, additive, interactive and included in normal metrics",
  { timeout: 120000 },
  async (t) => {
    const f = await civicFixture(t);
    await seedDemoData(f.db, "operator@example.test");
    await seedDemoExpansion(f.db, "operator@example.test");
    const preserved = [
      "profiles",
      "issues",
      "missions",
      "issue_events",
      "resolution_verifications",
      "discussion_threads",
      "discussion_comments",
      "campaigns",
      "campaign_items",
      "contributions",
      "posts",
      "resource_requests",
      "resource_pledges",
      "mission_signups",
      "confirmations",
      "organisation_members",
      "platform_settings",
    ];
    const before = new Map<string, unknown[]>();
    for (const table of preserved)
      before.set(
        table,
        Array.from(
          await f.db.execute(
            sql.raw(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`),
          ),
        ),
      );
    const originalOrgs = Array.from(
      await f.db.execute(sql`SELECT * FROM organisations ORDER BY id`),
    );
    const result = await seedDemoShowcase(f.db, "operator@example.test", {
      uploadRoot: f.uploadRoot,
    });
    assert.equal(result.inserted, true);
    assert.deepEqual(result.counts, showcaseCounts);
    assert.equal(result.enrichedOrganisations, 6);
    const rerun = await seedDemoShowcase(f.db, "operator@example.test", {
      uploadRoot: f.uploadRoot,
    });
    assert.equal(rerun.inserted, false);
    for (const table of preserved) {
      const after = new Set(
        Array.from(await f.db.execute(sql.raw(`SELECT to_jsonb(t) AS row FROM ${table} t`))).map(
          (row) => JSON.stringify(row),
        ),
      );
      for (const original of before.get(table)!)
        assert.ok(after.has(JSON.stringify(original)), `${table}: preserved original row`);
    }
    const finalOrgs = Array.from(
      await f.db.execute(
        sql`SELECT * FROM organisations WHERE slug NOT LIKE ${showcaseNamespace + "%"} ORDER BY id`,
      ),
    );
    for (const [index, original] of originalOrgs.entries()) {
      const current = finalOrgs[index];
      assert.notEqual(current.cover_url, original.cover_url);
      assert.equal(Number(current.profile_revision), Number(original.profile_revision) + 1);
      assert.equal(Number(current.team_revision), Number(original.team_revision) + 1);
      for (const key of Object.keys(original).filter(
        (key) => !["cover_url", "profile_revision", "team_revision"].includes(key),
      ))
        assert.deepEqual(current[key], original[key], `organisation.${key} preserved`);
    }
    const distribution = Array.from(
      await f.db.execute(
        sql`SELECT status,count(*)::int AS n FROM issues WHERE slug LIKE ${showcaseNamespace + "%"} GROUP BY status`,
      ),
    );
    assert.deepEqual(
      Object.fromEntries(distribution.map((r) => [r.status, r.n])),
      showcaseIssueCounts,
    );
    const photos = Array.from(
      await f.db.execute(
        sql`SELECT photo_url,after_photo_url FROM issues WHERE slug LIKE ${showcaseNamespace + "%"}`,
      ),
    );
    assert.equal(new Set(photos.map((r) => r.photo_url)).size, 180);
    assert.equal(new Set(photos.map((r) => r.after_photo_url).filter(Boolean)).size, 55);
    const all = (await f.call("GET", "/home?scope=everywhere")).body.data;
    assert.deepEqual(all.stats, { issues: 216, resolved: 30, volunteers: 192, organisations: 16 });
    const directory = (await f.call("GET", "/organisations?scope=everywhere")).body.data
      .organisations;
    const newLogos = directory
      .filter((org: { slug: string }) => org.slug.startsWith(showcaseNamespace))
      .map((org: { logo: string }) => org.logo);
    assert.equal(newLogos.length, 10);
    assert.equal(new Set(newLogos).size, 10);
    assert.ok(newLogos.every((logo: string) => /^\/media\/demo-v3\/logo-\d{3}\.svg$/.test(logo)));
    assert.equal(
      (await f.call("GET", "/issues?scope=everywhere&state=resolved")).body.data.total,
      30,
    );
    const insight = (await f.call("GET", "/insights?city=mumbai")).body.data;
    assert.equal(
      insight.status.reduce((n: number, row: { count: number }) => n + row.count, 0),
      96,
    );
    assert.equal(
      (await f.db.execute(sql`SELECT count(*)::int AS n FROM organisations WHERE verified`))[0].n,
      0,
    );
    for (const table of ["notifications", "notification_deliveries", "donation_orders"])
      assert.equal(
        (await f.db.execute(sql.raw(`SELECT count(*)::int AS n FROM ${table}`)))[0].n,
        0,
        `no synthetic ${table}`,
      );
    assert.equal(
      (
        await f.db.execute(
          sql`SELECT count(*)::int AS n FROM discussion_comments WHERE body LIKE '%(Demo)' AND parent_id IS NOT NULL`,
        )
      )[0].n,
      150,
    );
    assert.equal(
      (await f.db.execute(sql`SELECT count(*)::int AS n FROM resolution_verifications`))[0].n,
      35,
    );
    const [invalidReviewer] = await f.db.execute(
      sql`SELECT count(*)::int AS n FROM resolution_verifications v JOIN issues i ON i.id=v.issue_id WHERE v.user_id=i.reporter_id OR v.user_id=i.completed_by OR EXISTS(SELECT 1 FROM organisation_members m WHERE m.org_id=i.org_id AND m.user_id=v.user_id)`,
    );
    assert.equal(invalidReviewer.n, 0);
    const [misplaced] = await f.db.execute(
      sql`SELECT count(*)::int AS n FROM missions m JOIN issues i ON i.id=m.issue_id WHERE m.slug LIKE ${showcaseNamespace + "%"} AND (m.neighbourhood<>i.neighbourhood OR m.lat<>i.lat OR m.lng<>i.lng)`,
    );
    assert.equal(misplaced.n, 0);
    const [portrait] = await f.db.execute(
      sql`SELECT avatar_key,public_id FROM profiles WHERE user_id='operator+user-demo-1001@example.test'`,
    );
    const bytes = await readFile(path.join(f.uploadRoot, String(portrait.avatar_key)));
    assert.equal(bytes[0], 255);
    assert.equal(
      (await f.app.inject({ method: "GET", url: `/media/${portrait.avatar_key}` })).statusCode,
      200,
    );
    const participant = await f.login("participant@example.test");
    const [report] = await f.db.execute(
      sql`SELECT slug FROM issues WHERE slug LIKE ${showcaseNamespace + "%"} AND status='reported' ORDER BY id LIMIT 1`,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/discussions/issue/${report.slug}/comments`,
          { body: "I can help document the next steps for this example." },
          participant,
        )
      ).status,
      201,
    );
    const [overconfirmed] = await f.db.execute(
      sql`SELECT count(*)::int AS n FROM issues i WHERE i.slug LIKE ${showcaseNamespace + "%"} AND i.status='reported' AND (SELECT count(*) FROM confirmations c WHERE c.issue_id=i.id)>=2`,
    );
    assert.equal(overconfirmed.n, 0);
    assert.equal(
      (await f.call("POST", "/issues/confirm", { slug: report.slug }, participant)).status,
      200,
    );
    assert.equal(
      (await f.call("GET", `/issues/${report.slug}`)).body.data.issue.status,
      "community_verified",
    );
    const [event] = await f.db.execute(
      sql`SELECT slug FROM missions WHERE slug LIKE ${showcaseNamespace + "%"} ORDER BY id LIMIT 1`,
    );
    assert.equal(
      (await f.call("POST", "/missions/join", { slug: event.slug }, participant)).status,
      200,
    );
    assert.equal((await readdir(path.join(f.uploadRoot, "avatars"))).length, 60);
  },
);

test(
  "showcase identity collisions roll back before changing content or writing portraits",
  { timeout: 60000 },
  async (t) => {
    const f = await civicFixture(t);
    await seedDemoData(f.db, "operator@example.test");
    await f.db.execute(
      sql`INSERT INTO profiles(user_id,display_name) VALUES('operator+user-demo-1001@example.test','Existing account')`,
    );
    const before = Array.from(
      await f.db.execute(sql`SELECT to_jsonb(p) AS row FROM profiles p ORDER BY user_id`),
    );
    await assert.rejects(
      () => seedDemoShowcase(f.db, "operator@example.test", { uploadRoot: f.uploadRoot }),
      /already exist/,
    );
    assert.deepEqual(
      Array.from(
        await f.db.execute(sql`SELECT to_jsonb(p) AS row FROM profiles p ORDER BY user_id`),
      ),
      before,
    );
    assert.equal(
      (
        await f.db.execute(
          sql`SELECT count(*)::int AS n FROM issues WHERE slug LIKE ${showcaseNamespace + "%"}`,
        )
      )[0].n,
      0,
    );
    await assert.rejects(() => readdir(path.join(f.uploadRoot, "avatars")), { code: "ENOENT" });
  },
);

test(
  "showcase preserves a legacy organisation moved to a custom community",
  { timeout: 60000 },
  async (t) => {
    const f = await civicFixture(t);
    await seedDemoData(f.db, "operator@example.test");
    await f.db.execute(
      sql`INSERT INTO cities(slug,name,region,country,lat,lng,timezone) VALUES('custom-community','Custom community','Sample region','IN',21,78,'Asia/Kolkata')`,
    );
    await f.db.execute(
      sql`UPDATE organisations SET city_slug='custom-community',city='Custom community',cover_url='/media/custom-cover.jpg' WHERE slug='uk-demo-v1-delhi-organisation'`,
    );
    const [before] = await f.db.execute(
      sql`SELECT to_jsonb(o) AS row FROM organisations o WHERE slug='uk-demo-v1-delhi-organisation'`,
    );
    const result = await seedDemoShowcase(f.db, "operator@example.test", {
      uploadRoot: f.uploadRoot,
    });
    assert.equal(result.inserted, true);
    assert.equal(result.enrichedOrganisations, 5);
    const [after] = await f.db.execute(
      sql`SELECT to_jsonb(o) AS row FROM organisations o WHERE slug='uk-demo-v1-delhi-organisation'`,
    );
    assert.deepEqual(after, before);
  },
);
