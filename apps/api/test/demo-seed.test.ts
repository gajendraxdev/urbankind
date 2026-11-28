import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { demoEmail, seedDemoData } from "../src/services/demo-seed.ts";
import { starterCities } from "@urbankind/shared";
import { readFile } from "node:fs/promises";

test(
  "city repair updates only versioned demo reports and preserves report identity",
  { timeout: 90000 },
  async (t) => {
    // Seed through the current ORM schema, then exercise the historical repair
    // against deliberately corrupted versioned locations. Reapplication is safe.
    const f = await civicFixture(t);
    await seedDemoData(f.db, "operator@example.test");
    await f.db.execute(sql`UPDATE issues SET city_slug='pune' WHERE demo`);
    await f.db.execute(
      sql`UPDATE issues SET demo=false WHERE slug='uk-demo-v1-bengaluru-report-2'`,
    );
    const before = Array.from(
      await f.db.execute(sql`SELECT id,slug,lat,lng,photo_url,title FROM issues ORDER BY id`),
    );
    const repair = await readFile(
      new URL("../../../packages/db/drizzle/0013_demo_report_cities.sql", import.meta.url),
      "utf8",
    );
    await f.db.execute(sql.raw(repair));
    await f.db.execute(sql.raw(repair));
    const after = Array.from(
      await f.db.execute(sql`SELECT id,slug,lat,lng,photo_url,title FROM issues ORDER BY id`),
    );
    assert.deepEqual(after, before);
    const rows = Array.from(await f.db.execute(sql`SELECT slug,city_slug,demo FROM issues`));
    for (const row of rows) {
      const expected = row.demo
        ? String(row.slug)
            .replace("uk-demo-v1-", "")
            .replace(/-report-\d$/, "")
        : "pune";
      assert.equal(row.city_slug, expected, String(row.slug));
    }
  },
);

test(
  "small demo seed is connected, labelled, idempotent and uses normal application counts and permissions",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    const cookie = await f.login("real-neighbour@example.test");
    assert.equal(
      (
        await f.call(
          "POST",
          "/organisations",
          {
            name: "Existing neighbourhood group",
            kind: "collective",
            summary: "An existing organisation which must remain unchanged.",
            about: "This pre-existing record must survive seeding and hiding the examples.",
            focus: "Community",
            city: "pune",
            neighbourhood: "Central",
            cover: "",
            website: "",
          },
          cookie,
        )
      ).status,
      201,
    );
    await f.db.execute(
      sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,publication_status) VALUES('existing-real-report','Existing community report','A pre-existing published report.','parks','low','reported','Central','Existing location',18.52,73.85,'/media/park.jpg','Existing neighbour','published')`,
    );
    const originalSessions = Array.from(await f.db.execute(sql`SELECT * FROM sessions`)).length;
    assert.equal(demoEmail("owner@example.test", "user", 2), "owner+user-demo-02@example.test");
    const first = await seedDemoData(f.db, "owner@example.test", new Date("2026-11-27T10:00:00Z"));
    assert.equal(first.inserted, true);
    assert.equal(first.counts.profiles, 18);
    assert.equal((await seedDemoData(f.db, "owner@example.test")).inserted, false);
    const counts = Array.from(
      await f.db.execute(sql`SELECT
    (SELECT count(*)::int FROM organisations WHERE demo) AS organisations,
    (SELECT count(*)::int FROM profiles) AS profiles,
    (SELECT count(*)::int FROM issues WHERE demo) AS reports,
    (SELECT count(*)::int FROM missions WHERE demo) AS missions,
    (SELECT count(*)::int FROM campaigns WHERE simulated) AS campaigns,
    (SELECT count(*)::int FROM contributions WHERE simulated) AS gifts,
    (SELECT count(*)::int FROM posts) AS updates,
    (SELECT count(*)::int FROM discussion_comments WHERE body LIKE '%(Demo)') AS comments`),
    )[0];
    assert.deepEqual(
      { ...counts },
      {
        organisations: 6,
        profiles: 19,
        reports: 12,
        missions: 6,
        campaigns: 3,
        gifts: 6,
        updates: 6,
        comments: 18,
      },
    );
    assert.equal(
      Array.from(await f.db.execute(sql`SELECT * FROM sessions`)).length,
      originalSessions,
    );
    assert.equal((await f.call("GET", "/demo/status")).body.data.enabled, true);
    const directory = (await f.call("GET", "/organisations?scope=everywhere")).body.data
      .organisations;
    assert.equal(directory.length, 7);
    assert.ok(
      directory
        .filter((o: { demo: boolean }) => o.demo)
        .every(
          (o: { demo: boolean; verified: boolean; name: string }) =>
            o.demo && !o.verified && o.name.endsWith("(Demo)"),
        ),
    );
    assert.equal((await f.call("GET", "/organisations")).body.data.organisations.length, 2);
    const discovery = (await f.call("GET", "/issues?scope=everywhere&limit=50")).body.data;
    assert.equal(discovery.issues.length, 13);
    assert.equal(discovery.total, 13);
    assert.equal((await f.call("GET", "/missions?scope=everywhere")).body.data.missions.length, 6);
    for (const city of starterCities.slice(0, 6)) {
      const local = (await f.call("GET", `/issues?city=${city.slug}`)).body.data.issues;
      assert.equal(local.filter((issue: { demo: boolean }) => issue.demo).length, 2, city.slug);
      assert.ok(
        local.every((issue: { city: string }) => issue.city === city.slug),
        city.slug,
      );
      const home = (await f.call("GET", `/home?city=${city.slug}`)).body.data;
      assert.equal(home.featured.city, city.slug);
    }
    assert.deepEqual((await f.call("GET", "/home")).body.data.stats, {
      issues: 3,
      resolved: 0,
      volunteers: 1,
      organisations: 2,
    });
    assert.equal((await f.call("GET", "/hotspots")).body.data.hotspots.length, 0);
    const comments = await f.call("GET", "/demo/discussions/issue/uk-demo-v1-pune-report-1");
    assert.equal(comments.status, 200);
    assert.equal(comments.body.data.comments.length, 1);
    const person = await f.call("GET", comments.body.data.comments[0].profile);
    assert.equal(person.status, 200);
    assert.match(person.body.data.profile.name, /\(Demo\)$/);
    assert.ok(!JSON.stringify(person.body.data).includes("@example.test"));
    await f.db.execute(
      sql`UPDATE profiles SET visibility='private' WHERE public_id=${person.body.data.profile.publicId}`,
    );
    assert.equal(
      (await f.call("GET", "/demo/discussions/issue/uk-demo-v1-pune-report-1")).body.data
        .comments[0].profile,
      null,
    );
    for (const [url, payload, expected] of [
      ["/missions/join", { slug: "uk-demo-v1-pune-morning" }, 200],
      ["/issues/confirm", { slug: "uk-demo-v1-pune-report-1" }, 200],
      ["/campaigns/contribute", { slug: "uk-demo-v1-pune-kit", amount: 500 }, 410],
      [
        "/posts",
        {
          organisation: "uk-demo-v1-pune-organisation",
          body: "An unrelated account cannot publish this update.",
        },
        403,
      ],
    ] as const)
      assert.equal((await f.call("POST", url, payload, cookie)).status, expected, url);
    const requests = (await f.call("GET", "/resource-requests")).body.data.requests;
    assert.equal(requests.length, 1);
    assert.equal(
      (
        await f.call(
          "POST",
          `/resource-requests/${requests[0].id}/pledge`,
          { quantity: 1, note: "I can contribute one pair of reusable gloves." },
          cookie,
        )
      ).status,
      201,
    );
    const post = (await f.call("GET", "/feed")).body.data.posts[0];
    assert.equal((await f.call("GET", `/posts/${post.id}`)).body.data.post.demo, true);
    assert.equal(
      (await f.call("GET", `/demo/discussions/post/${post.id}`)).body.data.comments.length,
      1,
    );
    await f.db.execute(
      sql`UPDATE platform_settings SET value=jsonb_set(value,'{enabled}','false'::jsonb) WHERE key='demo_data'`,
    );
    assert.equal(
      (await f.call("GET", "/organisations?scope=everywhere")).body.data.organisations.length,
      7,
    );
    const finalDiscovery = (await f.call("GET", "/issues?scope=everywhere&limit=50")).body.data;
    assert.equal(finalDiscovery.issues.length, 13);
    assert.equal(finalDiscovery.total, 13);
    assert.equal(
      (await f.call("GET", "/demo/discussions/issue/uk-demo-v1-pune-report-1")).status,
      200,
    );
    assert.equal(
      (await f.call("GET", "/me", undefined, cookie)).body.data.user.email,
      "real-neighbour@example.test",
    );
  },
);

test(
  "seeding refuses identity collisions atomically and never overwrites existing people",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    const cookie = await f.login("owner+org-demo-01@example.test");
    await assert.rejects(seedDemoData(f.db, "owner@example.test"));
    assert.equal(Array.from(await f.db.execute(sql`SELECT * FROM organisations`)).length, 0);
    assert.equal(Array.from(await f.db.execute(sql`SELECT * FROM profiles`)).length, 1);
    assert.equal(
      (await f.call("GET", "/me", undefined, cookie)).body.data.user.email,
      "owner+org-demo-01@example.test",
    );
  },
);
