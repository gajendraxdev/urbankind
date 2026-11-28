import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { seedDemoData } from "../src/services/demo-seed.ts";
import { seedDemoExpansion } from "../src/services/demo-expansion.ts";

test(
  "seeded records share normal counts, discussions and ownership without a data rewrite",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    await seedDemoData(f.db, "operator@example.test");
    await seedDemoExpansion(f.db, "operator@example.test");
    await f.db.execute(
      sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,publication_status,city_slug) SELECT 'new-mumbai-report','Waste near the walkway','Waste needs to be collected.','waste','low','reported',neighbourhood,address,lat,lng,photo_url,'Neighbour','published',city_slug FROM issues WHERE slug='uk-demo-v2-mumbai-waste'`,
    );
    const before = Array.from(
      await f.db.execute(
        sql`SELECT * FROM (SELECT 'issue' AS kind,to_jsonb(i) AS record FROM issues i UNION ALL SELECT 'organisation',to_jsonb(o) FROM organisations o UNION ALL SELECT 'profile',to_jsonb(p) FROM profiles p UNION ALL SELECT 'mission',to_jsonb(m) FROM missions m) records ORDER BY kind,record::text`,
      ),
    );
    await f.db.execute(
      sql`UPDATE platform_settings SET value=jsonb_set(value,'{enabled}','false') WHERE key IN ('demo_data','demo_data_v2')`,
    );
    const list = (await f.call("GET", "/issues?city=mumbai&state=all")).body.data;
    const home = (await f.call("GET", "/home?city=mumbai")).body.data;
    assert.equal(list.total, 7);
    assert.equal(home.stats.issues, 7);
    assert.equal(home.stats.volunteers, 2);
    assert.equal(home.stats.organisations, 1);
    assert.equal((await f.call("GET", "/home?scope=everywhere")).body.data.stats.issues, 37);
    const insights = (await f.call("GET", "/insights?city=mumbai")).body.data;
    assert.equal(
      insights.category.reduce((n: number, r: { count: number }) => n + r.count, 0),
      7,
    );
    assert.ok(
      (await f.call("GET", "/hotspots?city=mumbai")).body.data.hotspots.some(
        (r: { reports: number }) => r.reports >= 2,
      ),
    );
    const issue = (await f.call("GET", "/issues/uk-demo-v2-mumbai-waste")).body.data;
    assert.ok(issue.nearby.some((r: { slug: string }) => r.slug === "new-mumbai-report"));
    const after = Array.from(
      await f.db.execute(
        sql`SELECT * FROM (SELECT 'issue' AS kind,to_jsonb(i) AS record FROM issues i UNION ALL SELECT 'organisation',to_jsonb(o) FROM organisations o UNION ALL SELECT 'profile',to_jsonb(p) FROM profiles p UNION ALL SELECT 'mission',to_jsonb(m) FROM missions m) records ORDER BY kind,record::text`,
      ),
    );
    assert.deepEqual(
      after,
      before,
      "Read paths never rewrite content, identities, images or provenance",
    );
    const owner = await f.login("operator+org-demo-01@example.test"),
      outsider = await f.login("outsider@example.test"),
      admin = await f.login("profile-admin@example.test");
    assert.equal(
      (await f.call("GET", "/workspace/uk-demo-v1-pune-organisation/profile", undefined, owner))
        .status,
      200,
    );
    assert.equal(
      (await f.call("GET", "/workspace/uk-demo-v1-pune-organisation/profile", undefined, outsider))
        .status,
      403,
    );
    const target = "/discussions/issue/uk-demo-v1-pune-report-1";
    const locked = (await f.call("GET", target, undefined, admin)).body.data;
    assert.equal(locked.locked, true, "Existing stored discussion locks are preserved");
    assert.equal(
      (
        await f.call(
          "POST",
          target + "/comments",
          { body: "A normal comment follows moderation rules." },
          outsider,
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          target + "/settings",
          {
            locked: false,
            expectedRevision: locked.revision,
            note: "Opening this discussion for community contributions.",
          },
          outsider,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          target + "/settings",
          {
            locked: false,
            expectedRevision: locked.revision,
            note: "Opening this discussion for community contributions.",
          },
          admin,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          target + "/comments",
          { body: "A normal comment follows moderation rules." },
          outsider,
        )
      ).status,
      201,
    );
    const { reportImage } = await import("../src/services/report-image.ts");
    const photo = "/media/demo-v2/roads-01.jpg";
    const loaded = await reportImage({ photo_url: photo, key: null, provider: null, mime: null });
    assert.equal(loaded.mime, "image/jpeg");
    assert.deepEqual(
      loaded.bytes,
      await readFile(new URL("../../web/public" + photo, import.meta.url)),
    );
    for (const bad of [
      "/media/../../.env",
      "/media/%2e%2e/.env",
      "https://example.test/photo.jpg",
      "/media/sources.json",
    ])
      await assert.rejects(reportImage({ photo_url: bad, key: null, provider: null, mime: null }));
    await t.test(
      "bundled report images use the normal OpenAI worker",
      { skip: !process.env.SIMULATION_URL },
      async () => {
        const { config } = await import("../src/config.ts");
        config.openaiKey = "simulation-key";
        config.openaiModels = ["gpt-4.1-mini"];
        config.openaiModel = "gpt-4.1-mini";
        config.openaiBase = process.env.SIMULATION_URL + "/openai/require-context/v1";
        const [source] = await f.db.execute(
          sql`UPDATE issues SET analysis_status='queued' WHERE slug='uk-demo-v2-pune-roads' RETURNING id,summary,photo_url`,
        );
        await f.db.execute(sql`INSERT INTO image_jobs(issue_id) VALUES(${source.id})`);
        const { processNextJob } = await import("../src/services/image-queue.ts");
        assert.equal(await processNextJob(f.db), true);
        const [done] = await f.db.execute(
          sql`SELECT analysis_status,summary,photo_url,demo FROM issues WHERE id=${source.id}`,
        );
        assert.equal(done.analysis_status, "completed");
        assert.equal(done.summary, source.summary);
        assert.equal(done.photo_url, source.photo_url);
        assert.equal(done.demo, true);
      },
    );
  },
);
