import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { seedDemoData } from "../src/services/demo-seed.ts";
import { seedDemoExpansion, expansionCounts } from "../src/services/demo-expansion.ts";
import { joinMission } from "../src/services/mission-signups.ts";

test(
  "additive demo batch preserves existing records and uses normal workflows",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    await seedDemoData(f.db, "operator@example.test");
    const cookie = await f.login("participant@example.test");
    const tables = [
      "profiles",
      "organisations",
      "issues",
      "missions",
      "discussion_threads",
      "discussion_comments",
      "mission_signups",
      "platform_settings",
      "sessions",
      "login_codes",
      "confirmations",
      "issue_events",
      "campaigns",
      "contributions",
      "posts",
    ];
    const snapshot = new Map<string, unknown[]>();
    for (const table of tables)
      snapshot.set(
        table,
        Array.from(
          await f.db.execute(
            sql.raw(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`),
          ),
        ),
      );
    const counts = (await seedDemoExpansion(f.db, "operator@example.test")).counts;
    assert.deepEqual(counts, expansionCounts);
    assert.equal((await seedDemoExpansion(f.db, "operator@example.test")).inserted, false);
    for (const table of tables) {
      const after = Array.from(
        await f.db.execute(
          sql.raw(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`),
        ),
      );
      const serialized = new Set(after.map((row) => JSON.stringify(row)));
      for (const original of snapshot.get(table)!)
        assert.ok(serialized.has(JSON.stringify(original)), `${table}: existing row unchanged`);
      if (["profiles", "organisations", "sessions", "login_codes"].includes(table))
        assert.deepEqual(after, snapshot.get(table));
    }
    const reports = Array.from(
      await f.db.execute(
        sql`SELECT i.*,p.display_name FROM issues i JOIN profiles p ON p.user_id=i.reporter_id WHERE i.slug LIKE 'uk-demo-v2-%'`,
      ),
    );
    assert.equal(reports.length, 24);
    assert.equal(new Set(reports.map((r) => r.photo_url)).size, 24);
    assert.equal(new Set(reports.map((r) => r.reporter_id)).size, 18);
    assert.ok(
      reports.every(
        (r) =>
          r.demo && r.summary.toString().endsWith("(Demo)") && r.reporter_name === r.display_name,
      ),
    );
    const hashes = new Set<string>();
    const sources = JSON.parse(
      await readFile(
        new URL("../../web/public/media/demo-v2/sources.json", import.meta.url),
        "utf8",
      ),
    );
    assert.equal(sources.length, 30);
    for (const source of sources) {
      const bytes = await readFile(
        new URL(`../../web/public/media/demo-v2/${source.file}`, import.meta.url),
      );
      hashes.add(createHash("sha256").update(bytes).digest("hex"));
      assert.match(source.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      assert.ok(source.author && source.license && source.licenseUrl);
    }
    assert.equal(hashes.size, 30, "Distinct image bytes, not renamed copies");
    const list = (await f.call("GET", "/issues?scope=everywhere&limit=50")).body.data.issues;
    assert.equal(list.length, 36);
    assert.deepEqual((await f.call("GET", "/home?scope=everywhere")).body.data.stats, {
      issues: 36,
      resolved: 0,
      volunteers: 12,
      organisations: 6,
    });
    assert.equal((await f.call("GET", "/hotspots")).body.data.hotspots.length, 0);
    const ref = "uk-demo-v2-pune-roads",
      discussion = `/discussions/issue/${ref}`;
    assert.equal((await f.call("GET", discussion)).status, 200);
    assert.equal(
      (
        await f.call("POST", `${discussion}/comments`, {
          body: "Trying the discussion with useful context.",
        })
      ).status,
      401,
    );
    const posted = await f.call(
      "POST",
      `${discussion}/comments`,
      { body: "Trying the discussion with useful context." },
      cookie,
    );
    assert.equal(posted.status, 201, posted.response.body);
    const id = posted.body.data.id;
    assert.equal(
      (
        await f.call(
          "PATCH",
          `${discussion}/comments/${id}`,
          { body: "Updated practice comment with context.", expectedRevision: 1 },
          cookie,
        )
      ).status,
      200,
    );
    const replies = await f.call(
      "POST",
      `${discussion}/comments`,
      { body: "Replying to test a useful conversation.", parentId: id },
      cookie,
    );
    assert.equal(replies.status, 201, replies.response.body);
    const mission = "uk-demo-v2-pune-cleanup-practice";
    const joined = await f.call("POST", "/missions/join", { slug: mission }, cookie);
    assert.equal(joined.status, 200, joined.response.body);
    assert.equal(
      (await f.call("POST", "/missions/join", { slug: mission }, cookie)).body.data.added,
      false,
    );
    assert.equal((await f.call("POST", `/missions/${mission}/withdraw`, {}, cookie)).status, 200);
    assert.equal(
      (
        await f.call(
          "POST",
          "/discussions/mission/" + mission + "/comments",
          { body: "This is an online practice signup." },
          cookie,
        )
      ).status,
      201,
    );
    assert.equal(
      (await f.call("POST", "/missions/join", { slug: "uk-demo-v1-pune-morning" }, cookie)).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          "/discussions/issue/uk-demo-v1-pune-report-1/comments",
          { body: "Must remain read only." },
          cookie,
        )
      ).status,
      409,
    );
    assert.equal(
      (await f.call("POST", `/issues/${ref}/adopt`, { organisation: "any-org" }, cookie)).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/missions/${mission}/manage`,
          {
            action: "cancel",
            expectedRevision: 1,
            note: "An unrelated member cannot cancel this activity.",
          },
          cookie,
        )
      ).status,
      403,
    );
    await f.db.execute(
      sql`UPDATE platform_settings SET value=jsonb_set(value,'{enabled}','false') WHERE key='demo_data_v2'`,
    );
    assert.equal((await f.call("GET", discussion)).status, 200);
    assert.equal(
      (await f.call("GET", "/issues?scope=everywhere&limit=50")).body.data.issues.length,
      36,
    );
    assert.equal((await f.call("POST", "/missions/join", { slug: mission }, cookie)).status, 200);
    assert.equal(
      (await joinMission(f.db, mission, { id: "participant@example.test", name: "Participant" }))
        .added,
      false,
    );
    assert.equal(
      (
        await joinMission(f.db, "uk-demo-v1-pune-morning", {
          id: "participant@example.test",
          name: "Participant",
        })
      ).added,
      false,
    );
  },
);

test(
  "expansion refuses missing dependencies and collisions atomically",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    await assert.rejects(seedDemoExpansion(f.db, "operator@example.test"));
    await seedDemoData(f.db, "operator@example.test");
    await assert.rejects(seedDemoExpansion(f.db, "different@example.test"));
    await f.db.execute(
      sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name) VALUES('uk-demo-v2-chennai-accessibility','Reserved test collision','Must not be overwritten','access','low','reported','Test','Test',13,80,'/media/footpath.jpg','Existing person')`,
    );
    await assert.rejects(seedDemoExpansion(f.db, "operator@example.test"));
    assert.equal(
      Array.from(
        await f.db.execute(sql`SELECT 1 FROM issues WHERE demo AND slug LIKE 'uk-demo-v2-%'`),
      ).length,
      0,
    );
    assert.equal(
      Array.from(await f.db.execute(sql`SELECT 1 FROM platform_settings WHERE key='demo_data_v2'`))
        .length,
      0,
    );
  },
);
