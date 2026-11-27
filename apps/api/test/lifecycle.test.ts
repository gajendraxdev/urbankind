import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createDb, databaseUrl } from "@urbankind/db";
import { sql } from "drizzle-orm";
import sharp from "sharp";

test("multi-city civic lifecycle and permission boundaries", { timeout: 90000 }, async (t) => {
  const schema = `uk_test_${randomBytes(8).toString("hex")}`;
  const upload = path.resolve(`.test-uploads/${schema}`);
  process.env.UPLOAD_ROOT = upload;
  process.env.STORAGE_PROVIDER = "local";
  const { buildApp } = await import("../src/app.ts");
  const { config, safeNext } = await import("../src/config.ts");
  config.devAuth = true;
  config.emailKey = "";
  config.emailFrom = "";
  config.openaiKey = "";
  config.openaiModel = "gpt-4.1-mini";
  config.openaiModels = ["gpt-4.1-mini"];
  config.geocodingKey = "";
  config.admins = ["admin@example.test"];
  const db = createDb(databaseUrl());
  let app: ReturnType<typeof buildApp>["app"] | undefined;
  try {
    await db.execute(sql.raw(`CREATE SCHEMA ${schema}`));
    await db.execute(sql.raw(`SET search_path TO ${schema}`));
    const folder = fileURLToPath(new URL("../../../packages/db/drizzle/", import.meta.url));
    for (const name of (await readdir(folder)).filter((n) => n.endsWith(".sql")).sort()) {
      const statements = (await readFile(path.join(folder, name), "utf8")).split(
        "--> statement-breakpoint",
      );
      for (const statement of statements)
        if (statement.trim())
          await db.execute(sql.raw(statement.replaceAll('"public".', `"${schema}".`)));
    }
    const built = buildApp({ database: db, logger: false });
    app = built.app;
    await built.ready;
    const service = app;
    async function call(
      method: string,
      url: string,
      body?: unknown,
      cookie?: string,
      city = "mumbai",
      extra: Record<string, string> = {},
    ) {
      const response = await service.inject({
        method: method as "GET",
        url,
        headers: { "x-city": city, ...(cookie ? { cookie } : {}), ...extra },
        ...(body !== undefined ? { payload: body as Record<string, unknown> } : {}),
      });
      return { status: response.statusCode, ...response.json(), cookies: response.cookies };
    }
    async function login(email: string, ip: string) {
      const r = await call("POST", "/auth/request", { email }, undefined, "mumbai", {
        "x-test": ip,
      });
      assert.equal(r.status, 200, JSON.stringify(r));
      const verified = await call("POST", "/auth/verify", {
        email,
        code: r.data.devCode,
        admin: true,
      });
      assert.equal(verified.status, 200, JSON.stringify(verified));
      assert.equal(verified.data.user.onboarded, false);
      assert.equal(verified.data.user.admin, email === "admin@example.test");
      assert.equal(
        verified.data.redirectTo,
        email === "admin@example.test" ? "/admin" : "/onboarding?next=%2Fcity",
      );
      return `uk_session=${verified.cookies.find((c: { name: string }) => c.name === "uk_session").value}`;
    }
    const reporter = await login("reporter@example.test", "1"),
      owner = await login("owner@example.test", "2"),
      neighbour = await login("neighbour@example.test", "3"),
      admin = await login("admin@example.test", "4");
    const photo = await sharp({
      create: { width: 80, height: 60, channels: 3, background: "#33734d" },
    })
      .png()
      .toBuffer();
    async function uploadPhoto(cookie: string) {
      const boundary = "ukphoto";
      const payload = Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="photo.png"\r\nContent-Type: image/png\r\n\r\n`,
        ),
        photo,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      const response = await service.inject({
        method: "POST",
        url: "/media",
        headers: { cookie, "content-type": `multipart/form-data; boundary=${boundary}` },
        payload,
      });
      assert.equal(response.statusCode, 201, response.body);
      return response.json().data.key as string;
    }
    async function report(cookie: string, city = "mumbai", lat = 19.076, lng = 72.8777) {
      const fields = {
        title: "Litter collecting beside the community park",
        summary: "There are bags of litter beside the entrance to this public park.",
        category: "parks",
        severity: "medium",
        neighbourhood: "Central neighbourhood",
        address: "Community park entrance",
        lat: String(lat),
        lng: String(lng),
      };
      const boundary = "ukreport";
      const chunks: Buffer[] = [];
      for (const [name, value] of Object.entries(fields))
        chunks.push(
          Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
          ),
        );
      chunks.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="photo.png"\r\nContent-Type: image/png\r\n\r\n`,
        ),
        photo,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      );
      const response = await service.inject({
        method: "POST",
        url: "/issues",
        headers: {
          cookie,
          "x-city": city,
          "content-type": `multipart/form-data; boundary=${boundary}`,
        },
        payload: Buffer.concat(chunks),
      });
      if (response.statusCode == 201) {
        const slug = response.json().data.issue.slug;
        const approved = await call(
          "POST",
          `/admin/issues/${slug}/moderate`,
          { status: "published", note: "Synthetic civic evidence reviewed for lifecycle testing." },
          admin,
        );
        assert.equal(approved.status, 200, JSON.stringify(approved));
      }
      return { status: response.statusCode, ...response.json() };
    }
    let issueSlug = "",
      orgSlug = "",
      missionSlug = "";
    await t.test(
      "signup verifies identity, consumes codes, preserves profiles and rejects unsafe redirects",
      async () => {
        assert.equal(safeNext("//evil.example"), "/city");
        assert.equal(safeNext("/\\evil.example"), "/city");
        assert.equal(safeNext("/report"), "/report");
        assert.equal(safeNext("/\t/evil.example"), "/city");
        for (const next of ["/report", "//evil.example"]) {
          const callback = await service.inject({
            method: "GET",
            url: "/auth/google/callback?error=access_denied",
            headers: {
              cookie: `uk_oauth=${encodeURIComponent(JSON.stringify({ state: "cancelled", nonce: "test", verifier: "test", next }))}`,
            },
          });
          assert.equal(callback.statusCode, 302);
          const destination = new URL(callback.headers.location!);
          assert.equal(destination.pathname, "/login");
          assert.equal(destination.searchParams.get("next"), next === "/report" ? "/report" : null);
          assert.equal(destination.searchParams.get("error"), "google");
        }
        const { postSignInDestination } = await import("@urbankind/shared");
        assert.equal(
          postSignInDestination({ admin: true, onboarded: false }, "//evil.example"),
          "/admin",
        );
        assert.equal(
          postSignInDestination({ admin: true, onboarded: false }, "/report"),
          "/report",
        );
        assert.equal(
          postSignInDestination({ admin: false, onboarded: false }, "/report"),
          "/onboarding?next=%2Freport",
        );
        assert.equal(
          postSignInDestination({ admin: false, onboarded: true }, "/missions"),
          "/missions",
        );
        const adminProfile = await call("GET", "/me", undefined, admin);
        assert.equal(adminProfile.data.user.onboarded, false);
        assert.equal(adminProfile.data.user.admin, true);
        assert.equal((await call("GET", "/admin", undefined, admin)).status, 200);
        assert.equal((await call("GET", "/admin", undefined, reporter)).status, 403);
        const r = await call(
          "PATCH",
          "/me",
          {
            name: "Test Neighbour",
            city: "mumbai",
            role: "citizen",
            neighbourhood: "Central",
            interests: "Environment",
          },
          reporter,
        );
        assert.equal(r.status, 200);
        const me = await call("GET", "/me", undefined, reporter);
        assert.equal(me.data.user.name, "Test Neighbour");
        assert.equal(me.data.user.onboarded, true);
        const cooldown = await call("POST", "/auth/request", { email: "reporter@example.test" });
        assert.equal(cooldown.status, 200);
        const resend = await call("POST", "/auth/request", { email: "reporter@example.test" });
        assert.equal(resend.status, 429);
        const logout = await call("POST", "/auth/sign-out", {}, reporter);
        assert.equal(logout.status, 200);
        assert.equal((await call("GET", "/me", undefined, reporter)).data.user, null);
      },
    );
    // Create a fresh reporter session without resetting any real user's data.
    const reporterToken = randomBytes(32).toString("hex");
    const { hashCode } = await import("../src/modules/auth.ts");
    await db.execute(
      sql`INSERT INTO sessions(token,user_id,email,name,expires_at) VALUES(${hashCode(reporterToken)},'reporter@example.test','reporter@example.test','Test Neighbour',now()+interval '1 hour')`,
    );
    const reporterSession = `uk_session=${reporterToken}`;
    await t.test(
      "coordinates determine report geography independently of browsing and home location",
      async () => {
        const created = await report(reporterSession);
        assert.equal(created.status, 201, JSON.stringify(created));
        issueSlug = created.data.issue.slug;
        const mumbai = await call("GET", "/issues");
        assert.equal(mumbai.data.issues.length, 1);
        const pune = await call("GET", "/issues", undefined, undefined, "pune");
        assert.equal(pune.data.issues.length, 0);
        const elsewhere = await report(reporterSession, "pune");
        assert.equal(elsewhere.status, 201, JSON.stringify(elsewhere));
        assert.equal(elsewhere.data.issue.city, "mumbai");
        assert.equal((await report(reporterSession, "pune", 91)).status, 400);
        assert.equal((await call("GET", "/home")).data.city, "Mumbai");
        assert.equal((await call("GET", "/home")).data.stats.issues, 2);
        const hotspots = await call("GET", "/hotspots");
        assert.equal(hotspots.data.hotspots[0].reports, 2);
        assert.equal(
          (await call("GET", "/hotspots", undefined, undefined, "pune")).data.hotspots.length,
          0,
        );
        const remote = await report(reporterSession, "mumbai", 45.12, 10.23);
        assert.equal(remote.status, 201, JSON.stringify(remote));
        assert.match(remote.data.issue.city, /^area-/);
        const resolved = await call("POST", "/locations/resolve", { lat: 45.12, lng: 10.23 });
        const repeat = await call("POST", "/locations/resolve", { lat: 45.12, lng: 10.23 });
        assert.equal(resolved.data.city.slug, repeat.data.city.slug);
        assert.equal(resolved.data.city.slug, remote.data.issue.city);
        assert.equal(resolved.data.source, "coordinates");
        assert.equal(resolved.data.lat, 45.12);
        assert.equal(
          (await call("GET", "/me", undefined, reporterSession)).data.user.city,
          "mumbai",
        );
        assert.equal(
          (await call("GET", "/issues?scope=everywhere", undefined, undefined, "pune")).data.issues
            .length,
          3,
        );
        await db.execute(sql`UPDATE issues SET demo=true WHERE slug=${remote.data.issue.slug}`);
        assert.equal((await call("GET", "/issues?scope=everywhere")).data.issues.length, 2);
        assert.equal(
          (await call("GET", "/issues/nearby?lat=45.12&lng=10.23")).data.issues.length,
          0,
        );
      },
    );
    await t.test(
      "Google address components label new communities; provider failure keeps reporting available",
      async () => {
        const { addressParts } = await import("../src/services/locations.ts");
        assert.equal(
          addressParts([{ long_name: "Town", short_name: "Town", types: ["postal_town"] }]).name,
          "Town",
        );
        config.geocodingKey = "test-geocoding-key";
        const upstream = t.mock.method(
          globalThis,
          "fetch",
          async (input: string | URL | Request) => {
            const url = new URL(String(input));
            assert.equal(url.hostname, "maps.googleapis.com");
            assert.equal(url.searchParams.get("latlng"), "31.1048,77.1734");
            assert.equal(url.searchParams.get("key"), "test-geocoding-key");
            return Response.json({
              status: "OK",
              results: [
                {
                  formatted_address: "The Ridge, Shimla, Himachal Pradesh, India",
                  address_components: [
                    { long_name: "Shimla", short_name: "Shimla", types: ["locality"] },
                    {
                      long_name: "Himachal Pradesh",
                      short_name: "HP",
                      types: ["administrative_area_level_1"],
                    },
                    { long_name: "India", short_name: "IN", types: ["country"] },
                    {
                      long_name: "The Ridge",
                      short_name: "The Ridge",
                      types: ["sublocality_level_1"],
                    },
                  ],
                },
              ],
            });
          },
        );
        try {
          const place = await call("POST", "/locations/resolve", { lat: 31.1048, lng: 77.1734 });
          assert.equal(place.status, 200, JSON.stringify(place));
          assert.equal(place.data.city.name, "Shimla");
          assert.equal(place.data.city.region, "Himachal Pradesh");
          assert.equal(place.data.city.country, "IN");
          assert.equal(place.data.neighbourhood, "The Ridge");
          assert.equal(place.data.source, "google");
          upstream.mock.mockImplementation(
            async () => new Response("unavailable", { status: 503 }),
          );
          const fallback = await call("POST", "/locations/resolve", { lat: 19.076, lng: 72.8777 });
          assert.equal(fallback.status, 200);
          assert.equal(fallback.data.city.slug, "mumbai");
          assert.equal(fallback.data.source, "nearby");
        } finally {
          upstream.mock.restore();
          config.geocodingKey = "";
        }
      },
    );
    await t.test("organisation registration, ownership and review are enforced", async () => {
      const created = await call(
        "POST",
        "/organisations",
        {
          name: "Mumbai Community Test",
          kind: "collective",
          summary: "Working together for a cleaner local community.",
          about: "A test community collective organising local volunteer action.",
          focus: "Parks",
          city: "pune",
          neighbourhood: "Central",
          website: "",
          cover: "",
        },
        owner,
      );
      assert.equal(created.status, 201, JSON.stringify(created));
      orgSlug = created.data.slug;
      assert.equal(
        (
          await call(
            "PATCH",
            `/organisations/${orgSlug}`,
            {
              summary: "An unauthorised change to this organisation.",
              about: "An unauthorised change to organisation details.",
              focus: "Parks",
              website: "",
            },
            neighbour,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await call(
            "POST",
            `/organisations/${orgSlug}/verification`,
            {
              registrationNumber: "TEST-1234",
              note: "Registry entry can be independently checked at the test registry.",
            },
            owner,
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await call(
            "POST",
            `/admin/organisations/${orgSlug}/review`,
            {
              decision: "verified",
              note: "Identity checked against the test registry.",
              expectedRevision: 1,
            },
            neighbour,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await call(
            "POST",
            `/admin/organisations/${orgSlug}/review`,
            {
              decision: "verified",
              note: "Identity checked against the test registry.",
              expectedRevision: 1,
            },
            admin,
          )
        ).status,
        200,
      );
    });
    await t.test(
      "an organisation can adopt and organise outside its base; capacity remains enforced",
      async () => {
        assert.equal(
          (await call("POST", `/issues/${issueSlug}/adopt`, { organisation: orgSlug }, owner))
            .status,
          200,
        );
        const mission = await call(
          "POST",
          "/missions",
          {
            organisation: orgSlug,
            issue: issueSlug,
            title: "A neighbourhood clean-up together",
            summary: "Join our community to collect safe litter in the public park.",
            startsAt: new Date(Date.now() + 86400000).toISOString(),
            goal: 1,
            neighbourhood: "Central",
            address: "Community park entrance",
            lat: 19.076,
            lng: 72.8777,
            safety: "Wear gloves and avoid sharp or hazardous material.",
            bring: "Water and gloves",
            photo: "",
          },
          owner,
        );
        assert.equal(mission.status, 201, JSON.stringify(mission));
        missionSlug = mission.data.slug;
        assert.equal((await call("GET", `/missions/${missionSlug}`)).data.mission.city, "mumbai");
        assert.equal(
          (await call("GET", "/missions", undefined, undefined, "pune")).data.missions.length,
          0,
        );
        assert.equal(
          (await call("GET", "/missions?scope=everywhere", undefined, undefined, "pune")).data
            .missions.length,
          1,
        );
        assert.equal(
          (await call("POST", "/missions/join", { slug: missionSlug }, neighbour)).status,
          200,
        );
        assert.equal(
          (await call("POST", "/missions/join", { slug: missionSlug }, reporterSession)).status,
          409,
        );
      },
    );
    await t.test(
      "images are decoded and ownership is required for completion evidence",
      async () => {
        const image = await uploadPhoto(owner);
        const serving = await service.inject({
          method: "GET",
          url: `/media/${image}`,
          headers: { cookie: owner },
        });
        assert.equal(serving.statusCode, 200);
        assert.match(String(serving.headers["content-type"]), /image\/jpeg/);
        assert.equal(
          (
            await call(
              "POST",
              `/issues/${issueSlug}/completion`,
              {
                organisation: orgSlug,
                photo: image,
                note: "The park entrance has been cleaned and the safe litter removed.",
              },
              neighbour,
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await call(
              "POST",
              `/issues/${issueSlug}/completion`,
              {
                organisation: orgSlug,
                photo: image,
                note: "The park entrance has been cleaned and the safe litter removed.",
              },
              owner,
            )
          ).status,
          200,
        );
        assert.equal(
          (
            await call(
              "POST",
              `/issues/${issueSlug}/verify`,
              { note: "I checked the park and it is now clear." },
              owner,
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await call(
              "POST",
              `/issues/${issueSlug}/verify`,
              { note: "I checked the park and it is now clear." },
              reporterSession,
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await call(
              "POST",
              `/issues/${issueSlug}/verify`,
              { note: "I independently visited and checked the cleared park entrance." },
              neighbour,
            )
          ).status,
          200,
        );
        assert.equal(
          (await call("GET", `/issues/${issueSlug}`)).data.issue.status,
          "verified_resolved",
        );
        assert.equal((await call("GET", "/home")).data.stats.resolved, 1);
      },
    );
    await t.test(
      "campaigns, community posts and resource pledges persist with duplicate protection",
      async () => {
        const campaign = await call(
          "POST",
          "/campaigns",
          {
            organisation: orgSlug,
            mission: missionSlug,
            title: "Equipment for our local park mission",
            summary: "A transparent demonstration budget for community clean-up equipment.",
            items: [{ label: "Reusable gloves", estimate: 1000 }],
          },
          owner,
        );
        assert.equal(campaign.status, 201, JSON.stringify(campaign));
        const results = await Promise.all([
          call(
            "POST",
            "/campaigns/contribute",
            { slug: campaign.data.slug, amount: 500 },
            neighbour,
          ),
          call(
            "POST",
            "/campaigns/contribute",
            { slug: campaign.data.slug, amount: 500 },
            neighbour,
          ),
        ]);
        assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
        assert.equal(
          (await call("GET", `/campaigns/${campaign.data.slug}`)).data.campaign.raised,
          500,
        );
        assert.equal(
          (
            await call(
              "POST",
              "/posts",
              {
                organisation: orgSlug,
                body: "Our community has completed its first local park clean-up.",
              },
              owner,
            )
          ).status,
          201,
        );
        assert.equal((await call("GET", "/feed?scope=everywhere")).data.posts.length, 1);
        assert.equal(
          (
            await call(
              "POST",
              "/resource-requests",
              {
                organisation: orgSlug,
                kind: "resources",
                title: "Books for the community library",
                description: "We need good condition books to support our neighbourhood library.",
                quantity: 10,
                unit: "books",
              },
              owner,
            )
          ).status,
          201,
        );
        const requests = await call("GET", "/resource-requests?scope=everywhere");
        const id = requests.data.requests[0].id;
        assert.equal(
          (await call("GET", `/workspace/${orgSlug}/resources`, undefined, neighbour)).status,
          403,
        );
        assert.equal(
          (
            await call(
              "POST",
              `/resource-requests/${id}/pledge`,
              { quantity: 5, note: "I can bring five good condition books." },
              neighbour,
            )
          ).status,
          201,
        );
        assert.equal(
          (
            await call(
              "POST",
              `/resource-requests/${id}/pledge`,
              { quantity: 6, note: "I can bring six good condition books." },
              reporterSession,
            )
          ).status,
          409,
        );
      },
    );
    const managedResources = await call("GET", `/workspace/${orgSlug}/resources`, undefined, owner);
    assert.equal(managedResources.status, 200);
    assert.equal(managedResources.data.pledges[0].quantity, 5);
    await t.test(
      "unsafe origins, unauthorised administration and unconfigured AI fail clearly",
      async () => {
        assert.equal(
          (
            await call("POST", "/issues/confirm", { slug: issueSlug }, neighbour, "mumbai", {
              origin: "https://untrusted.example",
            })
          ).status,
          403,
        );
        assert.equal((await call("GET", "/admin", undefined, neighbour)).status, 403);
        assert.equal(
          (await call("POST", `/issues/${issueSlug}/analysis`, {}, reporterSession)).status,
          503,
        );
        assert.equal((await call("GET", "/notifications", undefined, owner)).status, 200);
      },
    );
    await t.test("code expiry, attempt limits and replay protection", async () => {
      async function otp(email: string, ip: string, code?: string) {
        const response = await service.inject({
          method: "POST",
          url: code === undefined ? "/auth/request" : "/auth/verify",
          remoteAddress: ip,
          payload: code === undefined ? { email } : { email, code },
        });
        if (response.statusCode == 201) {
          const slug = response.json().data.issue.slug;
          const approved = await call(
            "POST",
            `/admin/issues/${slug}/moderate`,
            {
              status: "published",
              note: "Synthetic civic evidence reviewed for lifecycle testing.",
            },
            admin,
          );
          assert.equal(approved.status, 200, JSON.stringify(approved));
        }
        return { status: response.statusCode, ...response.json() };
      }
      const email = "lockout@example.test",
        ip = "127.0.0.20",
        requested = await otp(email, ip);
      assert.equal(requested.status, 200);
      const wrong = requested.data.devCode === "000000" ? "111111" : "000000";
      for (let i = 0; i < 5; i++) assert.equal((await otp(email, ip, wrong)).status, 401);
      assert.equal((await otp(email, ip, requested.data.devCode)).status, 401);
      const single = "single-use@example.test",
        otherIp = "127.0.0.21",
        one = await otp(single, otherIp);
      assert.equal((await otp(single, otherIp, one.data.devCode)).status, 200);
      assert.equal((await otp(single, otherIp, one.data.devCode)).status, 401);
      const expired = "expired@example.test",
        expiredIp = "127.0.0.22",
        stale = await otp(expired, expiredIp);
      await db.execute(
        sql`UPDATE login_codes SET expires_at=now()-interval '1 minute' WHERE email=${expired}`,
      );
      assert.equal((await otp(expired, expiredIp, stale.data.devCode)).status, 401);
    });
    await t.test("worker retries failed jobs and recovers expired final leases", async () => {
      const { processNextJob } = await import("../src/services/image-queue.ts");
      config.openaiKey = "queue-test-without-network";
      const [issue] = await db.execute(sql`SELECT id FROM issues WHERE slug=${issueSlug}`);
      await db.execute(
        sql`UPDATE issues SET photo_url='reports/ffffffffffffffff.jpg',analysis_status='queued' WHERE id=${issue.id}`,
      );
      await db.execute(sql`INSERT INTO image_jobs(issue_id) VALUES(${issue.id})`);
      for (let i = 0; i < 3; i++) {
        assert.equal(await processNextJob(db), true);
        await db.execute(sql`UPDATE image_jobs SET available_at=now() WHERE issue_id=${issue.id}`);
      }
      const [job] = await db.execute(
        sql`SELECT status,attempts FROM image_jobs WHERE issue_id=${issue.id}`,
      );
      assert.equal(job.status, "failed");
      assert.equal(job.attempts, 3);
      await db.execute(
        sql`UPDATE image_jobs SET status='processing',locked_at=now()-interval '3 minutes' WHERE issue_id=${issue.id}`,
      );
      await processNextJob(db);
      const [recovered] = await db.execute(
        sql`SELECT status FROM image_jobs WHERE issue_id=${issue.id}`,
      );
      assert.equal(recovered.status, "failed");
      config.openaiKey = "";
    });
  } finally {
    if (app) await app.close();
    // Only this run's randomly named schema and upload folder are removed.
    assert.match(schema, /^uk_test_[a-f0-9]{16}$/);
    await db.execute(sql.raw(`DROP SCHEMA IF EXISTS ${schema} CASCADE`));
    await db.$client.end();
    await rm(upload, { recursive: true, force: true });
  }
});
