import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, rmdir, unlink } from "node:fs/promises";
import path from "node:path";
import { createDb, databaseUrl } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test("review regression boundaries", { timeout: 90000 }, async (t) => {
  const fixture = await civicFixture(t);
  const {
    call,
    login,
    uploadImage,
    editOrganisation,
    editProfile,
    reviewOrganisation,
    db,
    uploadRoot,
  } = fixture;
  const owner = await login("regression-owner@example.test");
  const reporter = await login("regression-reporter@example.test");
  const verifier = await login("regression-verifier@example.test");
  const admin = await login("profile-admin@example.test");
  const created = await call(
    "POST",
    "/organisations",
    {
      name: "Regression Garden Collective",
      kind: "collective",
      summary: "Helping neighbours care for shared green spaces.",
      about: "An isolated collective for testing civic permissions and workflow transitions.",
      focus: "Community gardens",
      city: "pune",
      neighbourhood: "Central",
      cover: "",
      website: "",
    },
    owner,
  );
  assert.equal(created.status, 201, created.response.body);
  const slug = created.body.data.slug;

  await t.test(
    "unauthenticated and oversized inputs stop before expensive field validation",
    async () => {
      const ordinary = {
        organisation: slug,
        mission: "test-mission",
        title: "A bounded test campaign",
        summary: "A synthetic campaign for validating request handling.",
        items: [{ label: "Supplies", estimate: 100 }],
      };
      assert.equal((await call("POST", "/campaigns", ordinary)).status, 401);
      const oversized = await call("POST", "/campaigns", {
        ...ordinary,
        items: Array.from({ length: 1000 }, () => ({})),
      });
      assert.equal(oversized.status, 413);
      assert.ok(oversized.response.body.length < 1000);
      const overPolicy = await call(
        "POST",
        "/campaigns",
        { ...ordinary, items: Array.from({ length: 21 }, () => ordinary.items[0]) },
        owner,
      );
      assert.equal(overPolicy.status, 400);
      assert.ok(overPolicy.response.body.length < 2000);
    },
  );

  await t.test("noise reports are classified, persisted and discoverable by category", async () => {
    const { classify } = await import("../src/domain.ts");
    assert.equal(classify("Loudspeaker noise continues late every evening").category, "noise");
    const photo = await uploadImage(reporter);
    const created = await call(
      "POST",
      "/issues",
      {
        title: "Loudspeaker noise beside the community square",
        summary: "Loudspeaker noise continues late every evening beside the public square.",
        category: "noise",
        severity: "medium",
        neighbourhood: "Central",
        address: "Community square",
        lat: 18.5204,
        lng: 73.8567,
        photo,
      },
      reporter,
    );
    assert.equal(created.status, 201, created.response.body);
    const issueSlug = created.body.data.issue.slug;
    assert.equal(
      (
        await call(
          "POST",
          `/admin/issues/${issueSlug}/moderate`,
          {
            status: "published",
            note: "Synthetic evidence manually reviewed for regression testing.",
          },
          admin,
        )
      ).status,
      200,
    );
    const detail = await call("GET", `/issues/${issueSlug}`);
    assert.equal(detail.body.data.issue.category, "noise");
    assert.equal(detail.body.data.issue.categoryLabel, "Noise");
    const nearby = await call("GET", "/issues/nearby?lat=18.5204&lng=73.8567&category=noise");
    assert.equal(nearby.status, 200, nearby.response.body);
    assert.ok(nearby.body.data.issues.some((issue: { slug: string }) => issue.slug === issueSlug));
  });

  await t.test(
    "stale editors cannot overwrite a newer profile or silently rebase their revision",
    async () => {
      const snapshot = (await call("GET", `/workspace/${slug}/profile`, undefined, owner)).body
        .data;
      assert.equal(
        (await editOrganisation(slug, { contactEmail: "new-contact@example.test" }, owner)).status,
        200,
      );
      const stale = await call(
        "PATCH",
        `/organisations/${slug}`,
        {
          ...snapshot.profile,
          expectedRevision: snapshot.revision,
          about: "An older editor changed the story without seeing the newer contact details.",
        },
        owner,
      );
      assert.equal(stale.status, 409);
      assert.equal(
        (await call("GET", `/organisations/${slug}`)).body.data.organisation.contactEmail,
        "new-contact@example.test",
      );
      assert.equal(
        (
          await call(
            "PATCH",
            `/organisations/${slug}`,
            { summary: "A profile edit without its required revision." },
            owner,
          )
        ).status,
        400,
      );
    },
  );

  await t.test(
    "an approval is bound to the identity request the administrator actually viewed",
    async () => {
      const submit = () =>
        call(
          "POST",
          `/organisations/${slug}/verification`,
          {
            registrationNumber: "TEST-REVISION-001",
            note: "Synthetic registration evidence for this specific organisation identity.",
          },
          owner,
        );
      await submit();
      const queue = (await call("GET", "/admin", undefined, admin)).body.data;
      const revision = queue.organisations.find(
        (org: { slug: string }) => org.slug === slug,
      ).review_revision;
      await editOrganisation(slug, { name: "A Different Organisation Identity" }, owner);
      await submit();
      const stale = await call(
        "POST",
        `/admin/organisations/${slug}/review`,
        {
          expectedRevision: revision,
          decision: "verified",
          note: "An old screen must not approve a different identity.",
        },
        admin,
      );
      assert.equal(stale.status, 409);
      assert.equal(
        (await call("GET", `/organisations/${slug}`)).body.data.organisation.verified,
        false,
      );
      assert.equal(
        (
          await reviewOrganisation(
            slug,
            { decision: "verified", note: "The current request was independently reviewed." },
            admin,
          )
        ).status,
        200,
      );
    },
  );

  await t.test(
    "the same independent verifier can verify a new resolution round without losing history",
    async () => {
      const photo = await uploadImage(reporter);
      const issue = await call(
        "POST",
        "/issues",
        {
          title: "Litter beside the garden entrance",
          summary: "Bags of litter are blocking the public garden entrance and need collection.",
          category: "parks",
          severity: "medium",
          neighbourhood: "Central",
          address: "The public garden entrance",
          lat: 18.5204,
          lng: 73.8567,
          photo,
        },
        reporter,
      );
      assert.equal(issue.status, 201, issue.response.body);
      const issueSlug = issue.body.data.issue.slug;
      assert.equal(
        (
          await call(
            "POST",
            `/admin/issues/${issueSlug}/moderate`,
            {
              status: "published",
              note: "Synthetic evidence manually reviewed for regression testing.",
            },
            admin,
          )
        ).status,
        200,
      );
      await call("POST", `/issues/${issueSlug}/adopt`, { organisation: slug }, owner);
      const after = await uploadImage(owner);
      const complete = () =>
        call(
          "POST",
          `/issues/${issueSlug}/completion`,
          {
            organisation: slug,
            photo: after,
            note: "The litter has been collected and the public entrance is clear.",
          },
          owner,
        );
      const verify = () =>
        call(
          "POST",
          `/issues/${issueSlug}/verify`,
          { note: "I independently checked that the entrance is clear." },
          verifier,
        );
      assert.equal((await complete()).status, 200);
      assert.equal((await verify()).status, 200);
      assert.equal(
        (
          await call(
            "POST",
            `/admin/issues/${issueSlug}/moderate`,
            { status: "reopened", note: "The litter returned and a second cleanup is needed." },
            admin,
          )
        ).status,
        200,
      );
      assert.equal((await complete()).status, 200);
      assert.equal((await verify()).status, 200);
      const rounds = await db.execute(
        sql`SELECT v.round FROM resolution_verifications v JOIN issues i ON i.id=v.issue_id WHERE i.slug=${issueSlug} ORDER BY v.round`,
      );
      assert.deepEqual(
        rounds.map((row) => row.round),
        [1, 2],
      );
    },
  );

  await t.test(
    "image retention removes old orphans but preserves recent drafts and private avatars",
    async () => {
      const orphan = await uploadImage(owner);
      const recent = await uploadImage(owner);
      const avatar = await uploadImage(owner);
      const profile = {
        bio: "A private test profile.",
        avatar,
        skills: [],
        languages: [],
        availability: "not_specified",
        visibility: "private",
        showCommunity: false,
        links: [],
      };
      assert.equal((await editProfile(profile, owner)).status, 200);
      await db.execute(
        sql`UPDATE media SET created_at=now()-interval '8 days' WHERE key IN (${orphan},${avatar})`,
      );
      const { cleanupUnusedMedia } = await import("../src/services/media-cleanup.ts");
      assert.equal(await cleanupUnusedMedia(db), 1);
      const remaining = await db.execute(
        sql`SELECT key FROM media WHERE key IN (${orphan},${recent},${avatar})`,
      );
      assert.deepEqual(new Set(remaining.map((row) => row.key)), new Set([recent, avatar]));
      const { getImage } = await import("../src/services/storage.ts");
      await assert.rejects(() => getImage(orphan, "local"));
      assert.ok((await getImage(avatar, "local")).length > 0);

      const retry = await uploadImage(owner);
      const location = path.resolve(uploadRoot, retry);
      assert.ok(location.startsWith(path.resolve(uploadRoot) + path.sep));
      await unlink(location);
      await mkdir(location);
      await db.execute(sql`UPDATE media SET created_at=now()-interval '8 days' WHERE key=${retry}`);
      assert.equal(await cleanupUnusedMedia(db), 0);
      const [claimed] = await db.execute(sql`SELECT deleting FROM media WHERE key=${retry}`);
      assert.equal(claimed.deleting, true);
      assert.equal((await editProfile({ ...profile, avatar: retry }, owner)).status, 400);
      await rmdir(location);
      await db.execute(
        sql`UPDATE media SET cleanup_after=now()-interval '1 second' WHERE key=${retry}`,
      );
      assert.equal(await cleanupUnusedMedia(db), 1);
    },
  );

  await t.test("cleanup skips an image that another database session is attaching", async () => {
    const key = await uploadImage(owner);
    await db.execute(sql`UPDATE media SET created_at=now()-interval '8 days' WHERE key=${key}`);
    const [current] = await db.execute(sql`SELECT current_schema() AS name`);
    assert.match(String(current.name), /^uk_test_[a-f0-9]{16}$/);
    const collector = createDb(databaseUrl());
    await collector.execute(sql.raw(`SET search_path TO ${current.name}`));
    const { ownedMedia } = await import("../src/services/media-records.ts");
    const { cleanupUnusedMedia } = await import("../src/services/media-cleanup.ts");
    let acquired!: () => void, release!: () => void;
    const ready = new Promise<void>((resolve) => {
      acquired = resolve;
    });
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const attaching = db.transaction(async (tx) => {
      await ownedMedia({ db: tx }, "regression-owner@example.test", key);
      await tx.execute(
        sql`UPDATE profiles SET avatar_key=${key} WHERE user_id='regression-owner@example.test'`,
      );
      acquired();
      await held;
    });
    try {
      await ready;
      assert.equal(await cleanupUnusedMedia(collector), 0);
    } finally {
      release();
      await attaching;
      await collector.$client.end();
    }
    const [retained] = await db.execute(sql`SELECT deleting FROM media WHERE key=${key}`);
    assert.equal(retained.deleting, false);
  });
});
