import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, rmdir, unlink } from "node:fs/promises";
import path from "node:path";
import { createDb, databaseUrl } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test("second review safety regressions", { timeout: 45000 }, async (t) => {
  const { db, call, login, uploadImage, uploadRoot, editProfile } = await civicFixture(t);
  const owner = await login("safety-owner@example.test");
  const neighbour = await login("safety-neighbour@example.test");
  const viewer = (await call("GET", "/me", undefined, owner)).body.data.user;
  const { publicId, avatarUrl: _avatarUrl, revision: _revision, ...details } = viewer.profile;

  await t.test("stale personal forms cannot republish a private profile", async () => {
    const published = await editProfile({ ...details, visibility: "public" }, owner);
    assert.equal(published.status, 200, published.response.body);
    const { publicId: _id, avatarUrl: _url, revision, ...snapshot } = published.body.data.profile;
    const privateSave = await call(
      "PATCH",
      "/me/profile",
      { ...snapshot, visibility: "private", expectedRevision: revision },
      owner,
    );
    assert.equal(privateSave.status, 200, privateSave.response.body);
    const stale = await call(
      "PATCH",
      "/me/profile",
      { ...snapshot, bio: "An old tab edits the bio.", expectedRevision: revision },
      owner,
    );
    assert.equal(stale.status, 409, stale.response.body);
    assert.equal((await call("GET", `/people/${publicId}`)).status, 404);
    const current = (await call("GET", "/me", undefined, owner)).body.data.user.profile;
    assert.equal(current.visibility, "private");
    assert.equal(current.bio, snapshot.bio);
    assert.equal(current.revision, revision + 1);
    assert.equal((await call("PATCH", "/me/profile", snapshot, owner)).status, 400);
    const writes = await Promise.all(
      ["first", "second"].map((bio) =>
        call(
          "PATCH",
          "/me/profile",
          { ...snapshot, visibility: "private", bio, expectedRevision: current.revision },
          owner,
        ),
      ),
    );
    assert.deepEqual(writes.map((write) => write.status).sort(), [200, 409]);
  });

  const registered = await call(
    "POST",
    "/organisations",
    {
      name: "Safety Garden Collective",
      kind: "collective",
      summary: "Neighbours caring for the shared community garden.",
      about: "An isolated collective for validating civic workflows and their history.",
      focus: "Community gardens",
      city: "pune",
      neighbourhood: "Central",
      website: "",
      cover: "",
    },
    owner,
  );
  assert.equal(registered.status, 201, registered.response.body);
  const org = registered.body.data.slug;
  await db.execute(sql`UPDATE organisations SET verified=true WHERE slug=${org}`);
  const mission = await call(
    "POST",
    "/missions",
    {
      organisation: org,
      title: "Future community garden mission",
      summary: "Neighbours will meet to care for the shared public garden.",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      goal: 1,
      neighbourhood: "Central",
      address: "Community garden entrance",
      lat: 18.5204,
      lng: 73.8567,
      safety: "Wear gloves and follow the organiser instructions.",
      bring: "Gloves",
      photo: "",
    },
    owner,
  );
  assert.equal(mission.status, 201, mission.response.body);
  const missionSlug = mission.body.data.slug;

  await t.test(
    "multiple campaigns keep one mission row and select the newest campaign",
    async () => {
      const campaigns: string[] = [];
      for (const index of [1, 2]) {
        const campaign = await call(
          "POST",
          "/campaigns",
          {
            organisation: org,
            mission: missionSlug,
            title: `Garden supplies campaign ${index}`,
            summary: "Demonstration budget for shared garden supplies.",
            items: [{ label: "Garden supplies", estimate: 1000 }],
          },
          owner,
        );
        assert.equal(campaign.status, 201, campaign.response.body);
        campaigns.push(campaign.body.data.slug);
      }
      assert.equal(
        (await call("POST", "/missions/join", { slug: missionSlug }, owner)).status,
        200,
      );
      const repeated = await call("POST", "/missions/join", { slug: missionSlug }, owner);
      assert.equal(repeated.status, 200, repeated.response.body);
      assert.equal(repeated.body.data.added, false);
      for (const endpoint of ["/missions", `/organisations/${org}`, "/activity"]) {
        const records = (await call("GET", endpoint, undefined, owner)).body.data.missions.filter(
          (entry: { slug: string }) => entry.slug === missionSlug,
        );
        assert.equal(records.length, 1, endpoint);
        assert.equal(records[0].volunteers, 1, endpoint);
        assert.equal(records[0].campaign.slug, campaigns[1], endpoint);
        assert.deepEqual(
          records[0].campaigns.map((campaign: { slug: string }) => campaign.slug),
          [...campaigns].reverse(),
          endpoint,
        );
      }
      assert.equal(
        (await call("GET", `/missions/${missionSlug}`)).body.data.mission.campaign.slug,
        campaigns[1],
      );
      for (const slug of campaigns)
        assert.equal((await call("GET", `/campaigns/${slug}`)).status, 200);
      await db.execute(
        sql`DELETE FROM mission_signups WHERE mission_id=(SELECT id FROM missions WHERE slug=${missionSlug})`,
      );
    },
  );

  await t.test("a signup waiting on completion rechecks the locked mission", async () => {
    const [schema] = await db.execute(sql`SELECT current_schema() AS name,pg_backend_pid() AS pid`);
    assert.match(String(schema.name), /^uk_test_[a-f0-9]{16}$/);
    const completing = createDb(databaseUrl());
    await completing.execute(sql.raw(`SET search_path TO ${schema.name}`));
    let joining: ReturnType<typeof call> | undefined;
    try {
      await completing.transaction(async (tx) => {
        await tx.execute(sql`SELECT id FROM missions WHERE slug=${missionSlug} FOR UPDATE`);
        joining = call("POST", "/missions/join", { slug: missionSlug }, neighbour);
        let waiting = false;
        for (let attempt = 0; attempt < 100; attempt++) {
          const [state] = await tx.execute(
            sql`SELECT wait_event_type FROM pg_stat_activity WHERE pid=${schema.pid}`,
          );
          if (state?.wait_event_type === "Lock") {
            waiting = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        assert.ok(waiting, "The signup must actually be waiting on the mission row lock.");
        await tx.execute(sql`UPDATE missions SET status='completed' WHERE slug=${missionSlug}`);
      });
      const result = await joining!;
      assert.equal(result.status, 409, result.response.body);
      const [remaining] = await db.execute(
        sql`SELECT count(*)::int AS n FROM mission_signups WHERE mission_id=(SELECT id FROM missions WHERE slug=${missionSlug})`,
      );
      assert.equal(remaining.n, 0);
      await db.execute(
        sql`UPDATE missions SET status='open',starts_at=now()-interval '1 second' WHERE slug=${missionSlug}`,
      );
      assert.equal(
        (await call("POST", "/missions/join", { slug: missionSlug }, neighbour)).status,
        409,
      );
    } finally {
      await completing.$client.end();
    }
  });

  await t.test(
    "failed cleanup batches back off and allow later eligible images through",
    async () => {
      const keys: string[] = [];
      for (let index = 0; index < 4; index++) {
        const key = await uploadImage(owner);
        keys.push(key);
        await db.execute(
          sql`UPDATE media SET created_at=now()-(${20 - index} * interval '1 day') WHERE key=${key}`,
        );
        if (index < 3) {
          const target = path.resolve(uploadRoot, key);
          assert.ok(target.startsWith(path.resolve(uploadRoot) + path.sep));
          await unlink(target);
          await mkdir(target);
        }
      }
      const { cleanupUnusedMedia } = await import("../src/services/media-cleanup.ts");
      assert.equal(await cleanupUnusedMedia(db), 0);
      assert.equal(await cleanupUnusedMedia(db), 1);
      assert.equal((await db.execute(sql`SELECT key FROM media WHERE key=${keys[3]}`)).length, 0);
      assert.equal(await cleanupUnusedMedia(db), 0);
      for (const key of keys.slice(0, 3)) {
        await rmdir(path.resolve(uploadRoot, key));
        await db.execute(
          sql`UPDATE media SET cleanup_after=now()-interval '1 second' WHERE key=${key}`,
        );
      }
      assert.equal(await cleanupUnusedMedia(db), 3);
    },
  );
});
