import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { demoEmail, seedDemoData } from "../src/services/demo-seed.ts";

test(
  "small demo seed is connected, labelled, idempotent and separate from real activity",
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
    assert.equal((await f.call("GET", "/issues?scope=everywhere")).body.data.issues.length, 13);
    assert.equal((await f.call("GET", "/missions?scope=everywhere")).body.data.missions.length, 6);
    assert.deepEqual((await f.call("GET", "/home")).body.data.stats, {
      issues: 1,
      resolved: 0,
      volunteers: 0,
      organisations: 0,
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
    for (const [url, payload] of [
      ["/missions/join", { slug: "uk-demo-v1-pune-morning" }],
      ["/issues/confirm", { slug: "uk-demo-v1-pune-report-1" }],
      ["/campaigns/contribute", { slug: "uk-demo-v1-pune-kit", amount: 500 }],
      [
        "/posts",
        {
          organisation: "uk-demo-v1-pune-organisation",
          body: "This must not publish real activity.",
        },
      ],
    ] as const)
      assert.equal((await f.call("POST", url, payload, cookie)).status, 409, url);
    const requests = (await f.call("GET", "/resource-requests")).body.data.requests;
    assert.equal(requests.length, 1);
    assert.equal(
      (
        await f.call(
          "POST",
          `/resource-requests/${requests[0].id}/pledge`,
          { quantity: 1, note: "This must not create a real pledge." },
          cookie,
        )
      ).status,
      409,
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
      1,
    );
    assert.equal((await f.call("GET", "/issues?scope=everywhere")).body.data.issues.length, 1);
    assert.equal(
      (await f.call("GET", "/demo/discussions/issue/uk-demo-v1-pune-report-1")).status,
      404,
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
