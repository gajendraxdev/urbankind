import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test("in-flight organisation mutations recheck access after completed manager revocation", async (t) => {
  const f = await civicFixture(t);
  const owner = await f.login("revocation-owner@example.test");
  const manager = await f.login("revocation-manager@example.test");
  const created = await f.call(
    "POST",
    "/organisations",
    {
      name: "Revocation regression collective",
      kind: "collective",
      summary: "Neighbours caring for shared public gardens.",
      about: "A disposable organisation for access regression tests.",
      focus: "Gardens",
      city: "pune",
      neighbourhood: "Central",
      website: "",
      cover: "",
    },
    owner,
  );
  assert.equal(created.status, 201, created.response.body);
  const org = created.body.data.slug;
  const photo = await f.uploadImage(manager);
  await f.db.execute(sql`UPDATE organisations SET verified=true WHERE slug=${org}`);
  await f.db.execute(
    sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,publication_status,org_id) VALUES ('revocation-adopt','Garden litter','Litter needs clearing from our shared garden.','waste','low','reported','Central','Garden entrance',18.52,73.85,'','Neighbour','published',null), ('revocation-complete','Garden litter','Litter needs clearing from our shared garden.','waste','low','action_planned','Central','Garden entrance',18.52,73.85,'','Neighbour','published',(SELECT id FROM organisations WHERE slug=${org}))`,
  );
  await f.db.execute(
    sql`INSERT INTO missions(slug,org_id,title,summary,neighbourhood,address,lat,lng,starts_at,volunteer_goal,photo_url,safety,bring,city_slug) VALUES ('revocation-mission',(SELECT id FROM organisations WHERE slug=${org}),'A garden morning','A disposable garden mission for access checks.','Central','Garden entrance',18.52,73.85,now()+interval '1 day',10,'','Wear gloves.','','pune')`,
  );
  const profile = (await f.call("GET", `/workspace/${org}/profile`, undefined, owner)).body.data;
  const cases: { method: "POST" | "PATCH"; path: string; body: unknown }[] = [
    {
      method: "POST",
      path: "/posts",
      body: { organisation: org, body: "A revoked manager must not publish this update." },
    },
    { method: "POST", path: "/issues/revocation-adopt/adopt", body: { organisation: org } },
    {
      method: "POST",
      path: "/issues/revocation-complete/completion",
      body: {
        organisation: org,
        photo,
        note: "A revoked manager must not submit completion evidence.",
      },
    },
    {
      method: "POST",
      path: "/missions",
      body: {
        organisation: org,
        title: "A revoked garden mission",
        summary: "A revoked manager must not create this mission.",
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        goal: 10,
        neighbourhood: "Central",
        address: "Garden entrance",
        lat: 18.52,
        lng: 73.85,
        safety: "Wear gloves and follow instructions.",
        photo: "",
      },
    },
    {
      method: "POST",
      path: "/campaigns",
      body: {
        organisation: org,
        mission: "revocation-mission",
        title: "A revoked garden campaign",
        summary: "A revoked manager must not create this campaign.",
        items: [{ label: "Gloves", estimate: 100 }],
      },
    },
    {
      method: "PATCH",
      path: `/organisations/${org}`,
      body: {
        expectedRevision: profile.revision,
        summary: "A revoked manager must not change this profile.",
      },
    },
    {
      method: "POST",
      path: `/organisations/${org}/verification`,
      body: {
        registrationNumber: "TEST-REGISTRATION",
        note: "A revoked manager must not submit identity details.",
      },
    },
  ];
  for (const scenario of cases)
    await t.test(`${scenario.method} ${scenario.path}`, { timeout: 15000 }, async () => {
      assert.equal(
        (
          await f.call(
            "POST",
            `/organisations/${org}/members`,
            { email: "revocation-manager@example.test", role: "admin" },
            owner,
          )
        ).status,
        200,
      );
      const team = (await f.call("GET", `/workspace/${org}/team`, undefined, owner)).body.data;
      const member = team.members.find((m: { role: string }) => m.role === "admin");
      const original = f.db.transaction;
      let entered!: () => void, resume!: () => void;
      const paused = new Promise<void>((resolve) => {
        entered = resolve;
      });
      const released = new Promise<void>((resolve) => {
        resume = resolve;
      });
      let first = true;
      f.db.transaction = async function (...args) {
        if (first) {
          first = false;
          entered();
          await released;
        }
        return original.apply(this, args);
      };
      const pending = f.call(scenario.method, scenario.path, scenario.body, manager);
      try {
        await paused;
        const removed = await f.call(
          "POST",
          `/organisations/${org}/team`,
          { action: "remove", member: member.id, expectedRevision: team.revision },
          owner,
        );
        assert.equal(removed.status, 200, removed.response.body);
        resume();
        const result = await pending;
        assert.equal(result.status, 403, result.response.body);
      } finally {
        resume();
        f.db.transaction = original;
      }
    });
  const rows = await f.db.execute(
    sql`SELECT (SELECT count(*)::int FROM posts) AS posts,(SELECT count(*)::int FROM campaigns) AS campaigns,(SELECT count(*)::int FROM missions) AS missions,(SELECT status FROM issues WHERE slug='revocation-adopt') AS adoption,(SELECT status FROM issues WHERE slug='revocation-complete') AS completion`,
  );
  assert.deepEqual(
    { ...rows[0] },
    { posts: 0, campaigns: 0, missions: 1, adoption: "reported", completion: "action_planned" },
  );
});

test("profile edits and team edits have independent revisions while stale writes still conflict", async (t) => {
  const f = await civicFixture(t);
  const owner = await f.login("revision-owner@example.test");
  await f.login("revision-member@example.test");
  const created = await f.call(
    "POST",
    "/organisations",
    {
      name: "Revision regression collective",
      kind: "collective",
      summary: "Neighbours caring for shared gardens.",
      about: "A disposable collective for revision checks.",
      focus: "Gardens",
      city: "pune",
      neighbourhood: "Central",
      website: "",
      cover: "",
    },
    owner,
  );
  const org = created.body.data.slug;
  const profile = (await f.call("GET", `/workspace/${org}/profile`, undefined, owner)).body.data;
  assert.equal(
    (
      await f.call(
        "POST",
        `/organisations/${org}/members`,
        { email: "revision-member@example.test", role: "member" },
        owner,
      )
    ).status,
    200,
  );
  const team = (await f.call("GET", `/workspace/${org}/team`, undefined, owner)).body.data;
  const edit = {
    expectedRevision: profile.revision,
    summary: "An edited introduction that survives a team change.",
  };
  assert.equal((await f.call("PATCH", `/organisations/${org}`, edit, owner)).status, 200);
  assert.equal((await f.call("PATCH", `/organisations/${org}`, edit, owner)).status, 409);
  const member = team.members.find((m: { role: string }) => m.role === "member");
  const removal = { action: "remove", member: member.id, expectedRevision: team.revision };
  assert.equal((await f.call("POST", `/organisations/${org}/team`, removal, owner)).status, 200);
  assert.equal((await f.call("POST", `/organisations/${org}/team`, removal, owner)).status, 409);
});
