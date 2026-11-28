import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { seedDemoData } from "../src/services/demo-seed.ts";
import { seedDemoShowcase } from "../src/services/demo-showcase.ts";
import {
  activateDemoSupport,
  activateVerifiedOrganisationSupport,
  demoSupportSettingKey,
} from "../src/services/demo-support.ts";

test(
  "explicit mock support activation is scoped, atomic and idempotent",
  { timeout: 120000 },
  async (t) => {
    const f = await civicFixture(t);
    const operator = "operator@example.test";
    await assert.rejects(activateDemoSupport(f.db, operator), /batches must already exist/);
    await seedDemoData(f.db, operator);
    await seedDemoShowcase(f.db, operator, { uploadRoot: f.uploadRoot });
    const owner = await f.login(operator);
    const other = await f.login("unrelated@example.test");
    const body = {
      name: "Existing real organisation",
      kind: "ngo",
      summary: "Existing organisation for preservation checks.",
      about: "This organisation is outside the sample namespaces.",
      focus: "Public spaces",
      city: "pune",
      neighbourhood: "Central",
      website: "",
      cover: "",
    };
    const real = await f.call("POST", "/organisations", body, owner);
    assert.equal(real.status, 201, real.response.body);
    await f.db.execute(
      sql`UPDATE organisations SET verified=true,verification_status='verified',verification_note='Existing independent review.' WHERE slug=${real.body.data.slug}`,
    );
    const unrelated = await f.call(
      "POST",
      "/organisations",
      { ...body, name: "Unrelated pending group" },
      other,
    );
    assert.equal(unrelated.status, 201);
    await f.db.execute(
      sql`UPDATE missions SET status='cancelled' WHERE slug='uk-demo-v1-pune-morning'`,
    );
    const beforeOrgs = Array.from(await f.db.execute(sql`SELECT * FROM organisations ORDER BY id`));
    const preservedTables = [
      "profiles",
      "missions",
      "issues",
      "posts",
      "discussion_comments",
      "mission_signups",
      "contributions",
      "campaigns",
      "campaign_items",
      "organisation_members",
      "notifications",
      "notification_deliveries",
      "donation_orders",
    ];
    const snapshots = new Map<string, unknown[]>();
    for (const table of preservedTables)
      snapshots.set(
        table,
        Array.from(
          await f.db.execute(
            sql.raw(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`),
          ),
        ),
      );
    await assert.rejects(
      activateDemoSupport(f.db, "wrong@example.test"),
      /identities do not match/,
    );

    // Fail after the first identity update to prove the backup and all mutations roll back together.
    await f.db.execute(
      sql.raw(
        "CREATE FUNCTION reject_mock_approval() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='demo.support_identity_approval' THEN RAISE EXCEPTION 'forced activation failure'; END IF; RETURN NEW; END $$",
      ),
    );
    await f.db.execute(
      sql.raw(
        "CREATE TRIGGER reject_mock_approval BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION reject_mock_approval()",
      ),
    );
    await assert.rejects(
      activateDemoSupport(f.db, operator),
      (error: Error) =>
        error.cause instanceof Error && /forced activation failure/.test(error.cause.message),
    );
    assert.deepEqual(
      Array.from(await f.db.execute(sql`SELECT * FROM organisations ORDER BY id`)),
      beforeOrgs,
    );
    assert.equal(
      (
        await f.db.execute(
          sql`SELECT count(*)::int AS n FROM platform_settings WHERE key=${demoSupportSettingKey}`,
        )
      )[0].n,
      0,
    );
    await f.db.execute(sql.raw("DROP TRIGGER reject_mock_approval ON audit_logs"));
    await f.db.execute(sql.raw("DROP FUNCTION reject_mock_approval()"));

    const result = await activateDemoSupport(f.db, operator);
    assert.deepEqual(result, {
      applied: true,
      counts: { demoOrganisations: 16, supportOrganisations: 17 },
    });
    const afterOrgs = Array.from(await f.db.execute(sql`SELECT * FROM organisations ORDER BY id`));
    for (const [index, before] of beforeOrgs.entries()) {
      const after = afterOrgs[index];
      if (before.demo) {
        assert.equal(after.verified, true);
        assert.equal(after.verification_status, "verified");
        assert.match(
          String(after.verification_note),
          /fictional organisation has no real-world identity certification/,
        );
        assert.equal(Number(after.review_revision), Number(before.review_revision) + 1);
        for (const key of Object.keys(before).filter(
          (k) =>
            !["verified", "verification_status", "verification_note", "review_revision"].includes(
              k,
            ),
        ))
          assert.deepEqual(after[key], before[key], `organisation.${key} preserved`);
        assert.equal(
          (await f.call("GET", `/support/organisation/${before.slug}`)).body.data.available,
          true,
        );
      } else assert.deepEqual(after, before, "real identity decisions remain intact");
    }
    for (const table of preservedTables)
      assert.deepEqual(
        Array.from(
          await f.db.execute(
            sql.raw(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`),
          ),
        ),
        snapshots.get(table),
        table,
      );
    assert.equal(
      (await f.call("GET", "/support/mission/uk-demo-v1-pune-morning")).body.data.available,
      false,
      "cancelled events stay closed",
    );
    assert.equal(
      (await f.call("GET", "/support/mission/uk-demo-v1-mumbai-morning")).body.data.available,
      true,
    );
    assert.equal(
      (await f.call("GET", "/support/campaign/uk-demo-v1-bengaluru-kit")).body.data.available,
      true,
    );
    assert.equal(
      (await f.call("GET", `/support/organisation/${unrelated.body.data.slug}`)).body.data
        .available,
      false,
    );
    const marker = (
      await f.db.execute(
        sql`SELECT value FROM platform_settings WHERE key=${demoSupportSettingKey}`,
      )
    )[0].value as { beforeVerification: unknown[]; beforeSupport: unknown[] };
    assert.equal(marker.beforeVerification.length, 16);
    assert.equal(marker.beforeSupport.length, 17);
    const order = await f.call(
      "POST",
      "/donation-orders",
      { kind: "mission", slug: "uk-demo-v1-mumbai-morning", amount: 500, requestKey: randomUUID() },
      other,
    );
    assert.equal(order.status, 201, order.response.body);
    assert.equal(order.body.data.mode, "mock");
    const finished = await f.call(
      "POST",
      `/donation-orders/${order.body.data.id}/complete`,
      { outcome: "success" },
      other,
    );
    assert.equal(finished.status, 200, finished.response.body);
    const support = (await f.call("GET", "/support/mission/uk-demo-v1-mumbai-morning")).body.data;
    assert.equal(support.mockTotal, 500);
    assert.equal(support.realTotal, 0);
    await f.db.execute(
      sql`UPDATE organisation_support_settings SET enabled=false,revision=revision+1 WHERE org_id=(SELECT id FROM organisations WHERE slug=${real.body.data.slug})`,
    );
    assert.equal((await activateDemoSupport(f.db, operator)).applied, false);
    assert.equal(
      (await f.call("GET", `/support/organisation/${real.body.data.slug}`)).body.data.available,
      false,
      "a rerun preserves later owner choices",
    );
    const namedSlug = unrelated.body.data.slug;
    await assert.rejects(
      activateVerifiedOrganisationSupport(f.db, operator, "bad' slug"),
      /explicit organisation slug/,
    );
    await assert.rejects(
      activateVerifiedOrganisationSupport(f.db, operator, "missing-group"),
      /already be verified/,
    );
    await assert.rejects(
      activateVerifiedOrganisationSupport(f.db, operator, namedSlug),
      /already be verified/,
    );
    await f.db.execute(
      sql`UPDATE organisations SET verified=true,verification_status='verified' WHERE slug=${namedSlug}`,
    );
    const namedBefore = Array.from(
      await f.db.execute(sql`SELECT * FROM organisations WHERE slug=${namedSlug}`),
    );
    assert.deepEqual(await activateVerifiedOrganisationSupport(f.db, operator, namedSlug), {
      applied: true,
      organisations: 1,
    });
    assert.deepEqual(
      Array.from(await f.db.execute(sql`SELECT * FROM organisations WHERE slug=${namedSlug}`)),
      namedBefore,
      "named settings operation preserves identity and content",
    );
    assert.equal(
      (await f.call("GET", `/support/organisation/${namedSlug}`)).body.data.available,
      true,
    );
    const namedMarker = (
      await f.db.execute(
        sql`SELECT value FROM platform_settings WHERE key=${`verified_support_activation_${namedSlug}`}`,
      )
    )[0].value as { beforeSupport: unknown };
    assert.equal(namedMarker.beforeSupport, null);
    await f.db.execute(
      sql`UPDATE organisation_support_settings SET enabled=false WHERE org_id=(SELECT id FROM organisations WHERE slug=${namedSlug})`,
    );
    assert.equal(
      (await activateVerifiedOrganisationSupport(f.db, operator, namedSlug)).applied,
      false,
    );
    assert.equal(
      (await f.call("GET", `/support/organisation/${namedSlug}`)).body.data.available,
      false,
      "named action also preserves later owner changes",
    );
  },
);
