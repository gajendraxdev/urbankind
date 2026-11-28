import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import { readFile, readdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createDb, databaseUrl } from "@urbankind/db";
import { sql } from "drizzle-orm";
import sharp from "sharp";

test(
  "admin settings, SMTP delivery and validated direct uploads",
  { timeout: 90000 },
  async (t) => {
    const schema = `uk_test_${randomBytes(8).toString("hex")}`,
      upload = path.resolve(`.test-uploads/${schema}`);
    process.env.UPLOAD_ROOT = upload;
    process.env.STORAGE_PROVIDER = "local";
    const { config } = await import("../src/config.ts"),
      { buildApp } = await import("../src/app.ts"),
      { hashCode } = await import("../src/modules/auth.ts");
    config.devAuth = true;
    config.openaiKey = "";
    config.openaiModel = "gpt-4.1-mini";
    config.openaiModels = ["gpt-4.1-mini", "gpt-4.1"];
    config.geocodingKey = "";
    config.emailFrom = "UrbanKind <test@example.test>";
    config.emailKey = "";
    config.smtpHost = "127.0.0.1";
    config.smtpUser = "";
    config.smtpPass = "";
    config.smtpSecure = false;
    config.production = false;
    process.env.EMAIL_PROVIDER = "smtp";
    config.admins = ["admin@example.test"];
    let rejectMail = false;
    const messages: string[] = [];
    const smtp = createServer((socket) => {
      socket.write("220 local-test ESMTP\r\n");
      let buffer = "",
        data = false,
        message = "";
      socket.on("data", (chunk) => {
        buffer += chunk.toString();
        let end;
        while ((end = buffer.indexOf("\r\n")) >= 0) {
          const line = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (data) {
            if (line === ".") {
              messages.push(message);
              message = "";
              data = false;
              socket.write("250 Accepted\r\n");
            } else message += line + "\n";
            continue;
          }
          if (/^(EHLO|HELO)/.test(line)) socket.write("250-local-test\r\n250 SIZE 5000000\r\n");
          else if (/^RCPT TO/.test(line) && rejectMail) socket.write("550 Recipient rejected\r\n");
          else if (/^DATA/.test(line)) {
            data = true;
            socket.write("354 End with dot\r\n");
          } else if (/^QUIT/.test(line)) {
            socket.end("221 Bye\r\n");
          } else socket.write("250 OK\r\n");
        }
      });
    });
    await new Promise<void>((resolve) => smtp.listen(0, "127.0.0.1", resolve));
    config.smtpPort = (smtp.address() as { port: number }).port;
    const db = createDb(databaseUrl());
    let app: ReturnType<typeof buildApp>["app"] | undefined;
    try {
      await db.execute(sql.raw(`CREATE SCHEMA ${schema}`));
      await db.execute(sql.raw(`SET search_path TO ${schema}`));
      const folder = fileURLToPath(new URL("../../../packages/db/drizzle/", import.meta.url));
      for (const name of (await readdir(folder)).filter((n) => n.endsWith(".sql")).sort())
        for (const statement of (await readFile(path.join(folder, name), "utf8")).split(
          "--> statement-breakpoint",
        ))
          if (statement.trim())
            await db.execute(sql.raw(statement.replaceAll('"public".', `"${schema}".`)));
      const built = buildApp({ database: db, logger: false });
      app = built.app;
      await built.ready;
      const tokens: Record<string, string> = {};
      for (const name of ["admin", "owner", "other"]) {
        tokens[name] = randomBytes(32).toString("hex");
        const email = `${name}@example.test`;
        await db.execute(sql`INSERT INTO profiles(user_id,display_name) VALUES(${email},${name})`);
        await db.execute(
          sql`INSERT INTO sessions(token,user_id,email,name,expires_at) VALUES(${hashCode(tokens[name])},${email},${email},${name},now()+interval '1 hour')`,
        );
      }
      const service = app;
      const call = async (method: string, url: string, body?: unknown, user?: string) => {
        const response = await service.inject({
          method: method as "GET",
          url,
          headers: user ? { cookie: `uk_session=${tokens[user]}` } : {},
          ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
        });
        return { status: response.statusCode, ...response.json() };
      };
      await t.test(
        "admin-only configuration is version checked, bounded, audited and secret-free",
        async () => {
          assert.equal((await call("GET", "/admin/integrations")).status, 401);
          assert.equal((await call("GET", "/admin/integrations", undefined, "owner")).status, 403);
          const read = await call("GET", "/admin/integrations", undefined, "admin");
          assert.equal(read.data.revision, 0);
          assert.equal(read.data.credentials.smtp, true);
          assert.equal(JSON.stringify(read.data).includes("smtpPass"), false);
          const settings = read.data.settings;
          assert.equal(
            (await call("PUT", "/admin/integrations", { settings, revision: 0 }, "owner")).status,
            403,
          );
          assert.equal(
            (
              await call(
                "PUT",
                "/admin/integrations",
                { settings: { ...settings, apiKey: "never-store-secrets" }, revision: 0 },
                "admin",
              )
            ).status,
            400,
          );
          assert.equal(
            (
              await call(
                "PUT",
                "/admin/integrations",
                {
                  settings: { ...settings, ai: { ...settings.ai, model: "not-allowed" } },
                  revision: 0,
                },
                "admin",
              )
            ).status,
            400,
          );
          assert.equal(
            (
              await call(
                "PUT",
                "/admin/integrations",
                {
                  settings: {
                    ...settings,
                    storage: { ...settings.storage, downloadUrlSeconds: 999999 },
                  },
                  revision: 0,
                },
                "admin",
              )
            ).status,
            400,
          );
          assert.equal(
            (await call("PUT", "/admin/integrations", { settings, revision: 0 }, "admin")).status,
            200,
          );
          assert.equal(
            (await call("PUT", "/admin/integrations", { settings, revision: 0 }, "admin")).status,
            409,
          );
          const audit = await db.execute(
            sql`SELECT action FROM audit_logs WHERE action='integrations.update'`,
          );
          assert.equal(audit.length, 1);
          config.openaiKey = "simulation-key";
          const paused = { ...settings, ai: { ...settings.ai, enabled: false } };
          assert.equal(
            (await call("PUT", "/admin/integrations", { settings: paused, revision: 1 }, "admin"))
              .status,
            200,
          );
          assert.equal((await call("GET", "/integrations")).data.ai, false);
          const { processNextJob } = await import("../src/services/image-queue.ts");
          assert.equal(await processNextJob(db), false);
          assert.equal(
            (await call("PUT", "/admin/integrations", { settings, revision: 2 }, "admin")).status,
            200,
          );
          config.openaiKey = "";
        },
      );
      await t.test(
        "SMTP sends a real protocol message and never exposes a development code after delivery",
        async () => {
          const request = await call("POST", "/auth/request", {
            email: "smtp-success@example.test",
          });
          assert.equal(request.status, 200, JSON.stringify(request));
          assert.equal(request.data.development, false);
          assert.equal(request.data.devCode, undefined);
          const code = /code is (\d{6})/.exec(messages.at(-1)!)?.[1];
          assert.ok(code);
          assert.equal(
            (await call("POST", "/auth/verify", { email: "smtp-success@example.test", code }))
              .status,
            200,
          );
          rejectMail = true;
          const failed = await call("POST", "/auth/request", {
            email: "smtp-failure@example.test",
          });
          assert.equal(failed.status, 502);
          assert.equal(messages.length, 1);
          assert.equal(
            (
              await db.execute(
                sql`SELECT 1 FROM login_codes WHERE email='smtp-failure@example.test'`,
              )
            ).length,
            0,
          );
          rejectMail = false;
          assert.equal(
            (await call("POST", "/auth/request", { email: "smtp-failure@example.test" })).status,
            200,
          );
        },
      );
      await t.test(
        "R2 staging, finalization, ownership and signed downloads",
        { skip: !process.env.SIMULATION_URL },
        async () => {
          process.env.STORAGE_PROVIDER = "r2";
          process.env.R2_ENDPOINT = `${process.env.SIMULATION_URL}/r2`;
          process.env.R2_BUCKET = "simulation-bucket";
          process.env.R2_ACCESS_KEY_ID = "simulation-access";
          process.env.R2_SECRET_ACCESS_KEY = "simulation-secret";
          config.openaiKey = "simulation-key";
          config.openaiBase = `${process.env.SIMULATION_URL}/openai/v1`;
          const photo = await sharp({
            create: { width: 64, height: 48, channels: 3, background: "#33734d" },
          })
            .withMetadata()
            .png()
            .toBuffer();
          assert.equal(
            (await call("POST", "/media/uploads", { mime: "image/png", size: photo.length }))
              .status,
            401,
          );
          assert.equal(
            (await call("POST", "/media/uploads", { mime: "text/html", size: 5 }, "owner")).status,
            400,
          );
          const ticket = await call(
            "POST",
            "/media/uploads",
            { mime: "image/png", size: photo.length },
            "owner",
          );
          assert.equal(ticket.status, 201, JSON.stringify(ticket));
          const url = new URL(ticket.data.url);
          assert.ok(url.searchParams.get("X-Amz-Signature"));
          assert.match(url.searchParams.get("X-Amz-SignedHeaders")!, /content-length/);
          assert.match(url.searchParams.get("X-Amz-SignedHeaders")!, /content-type/);
          const wrong = await fetch(ticket.data.url, {
            method: "PUT",
            headers: { "Content-Type": "image/jpeg" },
            body: photo,
          });
          assert.equal(wrong.status, 403);
          const wrongSize = await fetch(ticket.data.url, {
            method: "PUT",
            headers: ticket.data.headers,
            body: Buffer.concat([photo, Buffer.from([0])]),
          });
          assert.equal(wrongSize.status, 403);
          const put = await fetch(ticket.data.url, {
            method: "PUT",
            headers: ticket.data.headers,
            body: photo,
          });
          assert.equal(put.status, 200, await put.text());
          assert.equal(
            (await call("POST", `/media/uploads/${ticket.data.id}/complete`, {}, "other")).status,
            404,
          );
          const complete = await call(
            "POST",
            `/media/uploads/${ticket.data.id}/complete`,
            {},
            "owner",
          );
          assert.equal(complete.status, 201, JSON.stringify(complete));
          const key = complete.data.key;
          assert.match(key, /^community\/.+\.jpg$/);
          const repeated = await call(
            "POST",
            `/media/uploads/${ticket.data.id}/complete`,
            {},
            "owner",
          );
          assert.equal(repeated.data.key, key);
          assert.equal(
            (await service.inject({ method: "GET", url: `/media/${key}` })).statusCode,
            404,
          );
          const ownerView = await service.inject({
            method: "GET",
            url: `/media/${key}`,
            headers: { cookie: `uk_session=${tokens.owner}` },
          });
          assert.equal(ownerView.statusCode, 302, ownerView.body);
          const finalBytes = Buffer.from(
            await (await fetch(String(ownerView.headers.location))).arrayBuffer(),
          );
          const metadata = await sharp(finalBytes).metadata();
          assert.equal(metadata.format, "jpeg");
          assert.equal(metadata.exif, undefined);
          const thumbnail = await service.inject({
            method: "GET",
            url: `/media/${key}?size=thumb`,
            headers: { cookie: `uk_session=${tokens.owner}` },
          });
          assert.equal(thumbnail.statusCode, 302, thumbnail.body);
          assert.equal(thumbnail.headers["cache-control"], "private,no-store");
          const thumbnailUrl = new URL(String(thumbnail.headers.location));
          assert.ok(thumbnailUrl.pathname.endsWith("-thumb.webp"));
          const thumbnailBytes = Buffer.from(await (await fetch(thumbnailUrl)).arrayBuffer());
          const thumbnailMetadata = await sharp(thumbnailBytes).metadata();
          assert.equal(thumbnailMetadata.format, "webp");
          assert.ok(thumbnailMetadata.width! <= 128 && thumbnailMetadata.height! <= 128);
          assert.equal(
            (await service.inject({ method: "GET", url: `/media/${key}?size=thumb` })).statusCode,
            404,
          );
          const report = await call(
            "POST",
            "/issues",
            {
              photo: key,
              title: "Litter beside the community park",
              summary: "There are bags of litter near the public park entrance.",
              category: "waste",
              severity: "medium",
              neighbourhood: "Central",
              address: "Park entrance",
              lat: 19.076,
              lng: 72.8777,
            },
            "owner",
          );
          assert.equal(report.status, 201, JSON.stringify(report));
          assert.equal(report.data.issue.analysisStatus, "queued");
          const { processNextJob } = await import("../src/services/image-queue.ts");
          assert.equal(await processNextJob(db), true);
          const detail = await call("GET", `/issues/${report.data.issue.slug}`);
          assert.equal(detail.data.issue.analysisStatus, "completed");
          assert.equal(detail.data.issue.analysis.provider, "openai");
          const published = await service.inject({ method: "GET", url: `/media/${key}` });
          assert.equal(published.statusCode, 302);
          const tampered = new URL(String(published.headers.location));
          tampered.pathname = tampered.pathname.replace("/community/", "/incoming/");
          assert.equal((await fetch(tampered)).status, 403);
          const replay = await fetch(ticket.data.url, {
            method: "PUT",
            headers: ticket.data.headers,
            body: photo,
          });
          assert.equal(replay.status, 200);
          assert.deepEqual(
            Buffer.from(await (await fetch(String(published.headers.location))).arrayBuffer()),
            finalBytes,
          );
          const forged = Buffer.concat([
            Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
            Buffer.from("not an image"),
          ]);
          const bad = await call(
            "POST",
            "/media/uploads",
            { mime: "image/png", size: forged.length },
            "owner",
          );
          await fetch(bad.data.url, { method: "PUT", headers: bad.data.headers, body: forged });
          assert.equal(
            (await call("POST", `/media/uploads/${bad.data.id}/complete`, {}, "owner")).status,
            415,
          );
          const expired = await call(
            "POST",
            "/media/uploads",
            { mime: "image/png", size: photo.length },
            "owner",
          );
          await db.execute(
            sql`UPDATE media_uploads SET expires_at=now()-interval '1 minute' WHERE id=${expired.data.id}`,
          );
          assert.equal(
            (await call("POST", `/media/uploads/${expired.data.id}/complete`, {}, "owner")).status,
            409,
          );
          for (let i = 0; i < 5; i++)
            assert.equal(
              (
                await call(
                  "POST",
                  "/media/uploads",
                  { mime: "image/png", size: photo.length },
                  "owner",
                )
              ).status,
              201,
            );
          assert.equal(
            (
              await call(
                "POST",
                "/media/uploads",
                { mime: "image/png", size: photo.length },
                "owner",
              )
            ).status,
            429,
          );
          await db.execute(
            sql`UPDATE media_uploads SET expires_at=now()-interval '1 minute' WHERE status='pending'`,
          );
          const { cleanupExpiredUploads } = await import("../src/services/upload-cleanup.ts");
          await cleanupExpiredUploads(db);
          assert.ok(
            (await db.execute(sql`SELECT id FROM media_uploads WHERE expires_at<now()`)).length < 6,
          );
          process.env.STORAGE_PROVIDER = "local";
        },
      );
    } finally {
      if (app) await app.close();
      await new Promise<void>((resolve) => smtp.close(() => resolve()));
      assert.match(schema, /^uk_test_[a-f0-9]{16}$/);
      await db.execute(sql.raw(`DROP SCHEMA IF EXISTS ${schema} CASCADE`));
      await db.$client.end();
      await rm(upload, { recursive: true, force: true });
    }
  },
);
