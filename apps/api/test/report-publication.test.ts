import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test("report publication and private evidence boundaries", { timeout: 90000 }, async (t) => {
  const { app, call, login, uploadImage, db } = await civicFixture(t);
  const owner = await login("report-owner@example.test");
  const other = await login("report-other@example.test");
  const admin = await login("profile-admin@example.test");
  const { config } = await import("../src/config.ts");
  const { processNextJob } = await import("../src/services/image-queue.ts");
  async function readMedia(url: string, cookie?: string) {
    const response = await app.inject({ method: "GET", url, headers: cookie ? { cookie } : {} });
    return { status: response.statusCode };
  }
  async function submit() {
    const photo = await uploadImage(owner);
    const result = await call(
      "POST",
      "/issues",
      {
        title: "Litter beside the community park",
        summary: "Bags of litter are blocking the entrance to this community park.",
        category: "waste",
        severity: "medium",
        neighbourhood: "Central",
        address: "Community park entrance",
        lat: 18.5204,
        lng: 73.8567,
        photo,
      },
      owner,
    );
    assert.equal(result.status, 201, result.response.body);
    return { slug: result.body.data.issue.slug as string, photo, issue: result.body.data.issue };
  }
  async function moderate(slug: string, status: string, cookie = admin) {
    return call(
      "POST",
      `/admin/issues/${slug}/moderate`,
      { status, note: "Publication reviewed against the submitted evidence." },
      cookie,
    );
  }
  await t.test(
    "unavailable AI requires admin review; private details and photos do not leak",
    async () => {
      const { slug, photo, issue } = await submit();
      assert.equal(issue.publicationStatus, "review");
      assert.equal((await call("GET", `/issues/${slug}`)).status, 404);
      assert.equal((await call("GET", `/issues/${slug}`, undefined, other)).status, 404);
      assert.equal((await call("GET", `/issues/${slug}`, undefined, owner)).status, 200);
      assert.equal((await call("GET", `/issues/${slug}`, undefined, admin)).status, 200);
      for (const path of [`/media/${photo}`, `/uploads/${photo}`]) {
        assert.equal((await readMedia(path)).status, 404);
        assert.equal((await readMedia(path, other)).status, 404);
        assert.equal((await readMedia(path, owner)).status, 200);
        assert.equal((await readMedia(path, admin)).status, 200);
      }
      assert.equal((await call("GET", "/issues?scope=everywhere")).body.data.issues.length, 0);
      assert.equal(
        (await call("GET", "/issues/nearby?lat=18.5204&lng=73.8567")).body.data.issues.length,
        0,
      );
      assert.equal((await call("GET", "/home")).body.data.stats.issues, 0);
      assert.equal((await call("GET", "/hotspots")).body.data.hotspots.length, 0);
      assert.equal((await call("POST", "/issues/confirm", { slug }, other)).status, 409);
      assert.equal((await moderate(slug, "published", owner)).status, 403);
      assert.equal((await moderate(slug, "published")).status, 200);
      assert.equal((await call("GET", `/issues/${slug}`)).status, 200);
      assert.equal((await readMedia(`/media/${photo}`)).status, 200);
      assert.equal((await call("GET", "/home")).body.data.stats.issues, 1);
      assert.equal((await call("POST", "/issues/confirm", { slug }, owner)).status, 409);
      assert.equal((await moderate(slug, "rejected")).status, 200);
      assert.equal((await call("GET", `/issues/${slug}`)).status, 404);
      assert.equal((await readMedia(`/media/${photo}`)).status, 404);
      const activity = await call("GET", "/activity", undefined, owner);
      assert.equal(activity.body.data.reports[0].publicationStatus, "rejected");
    },
  );
  await t.test(
    "real worker applies relevance results without overriding admin decisions",
    { skip: !process.env.SIMULATION_URL },
    async () => {
      config.openaiKey = "simulation-key";
      config.openaiModels = ["gpt-4.1-mini"];
      config.openaiModel = "gpt-4.1-mini";
      for (const [scenario, expected] of [
        ["require-context", "published"],
        ["irrelevant", "review"],
        ["personal-data", "review"],
        ["admin-override", "rejected"],
      ] as const) {
        config.openaiBase = `${process.env.SIMULATION_URL}/openai/${scenario}/v1`;
        const { slug, photo, issue } = await submit();
        assert.equal(issue.publicationStatus, "pending");
        assert.equal((await readMedia(`/media/${photo}`)).status, 404);
        if (scenario === "admin-override")
          assert.equal((await moderate(slug, "rejected")).status, 200);
        assert.equal(await processNextJob(db), true);
        const detail = await call("GET", `/issues/${slug}`, undefined, owner);
        assert.equal(detail.body.data.issue.analysisStatus, "completed");
        assert.equal(detail.body.data.issue.publicationStatus, expected);
        assert.equal(
          (await call("GET", `/issues/${slug}`)).status,
          expected === "published" ? 200 : 404,
        );
        assert.equal(
          (await readMedia(`/media/${photo}`)).status,
          expected === "published" ? 200 : 404,
        );
      }
      config.openaiBase = `${process.env.SIMULATION_URL}/openai/unavailable/v1`;
      const { slug } = await submit();
      for (let attempt = 0; attempt < 3; attempt++) {
        assert.equal(await processNextJob(db), true);
        await db.execute(
          sql`UPDATE image_jobs SET available_at=now() WHERE issue_id=(SELECT id FROM issues WHERE slug=${slug})`,
        );
      }
      const failed = await call("GET", `/issues/${slug}`, undefined, owner);
      assert.equal(failed.body.data.issue.analysisStatus, "failed");
      assert.equal(failed.body.data.issue.publicationStatus, "review");
      assert.equal((await call("GET", `/issues/${slug}`)).status, 404);
      config.openaiKey = "";
    },
  );
});
