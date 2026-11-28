import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { randomBytes } from "node:crypto";
import { readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, databaseUrl } from "@urbankind/db";
import { sql } from "drizzle-orm";
import sharp from "sharp";

// New workflow suites can reuse isolation without touching seeded/public data.
export async function civicFixture(
  context: TestContext,
  options: { throughMigration?: number } = {},
) {
  const schema = `uk_test_${randomBytes(8).toString("hex")}`;
  const upload = path.resolve(".test-uploads", schema);
  process.env.UPLOAD_ROOT = upload;
  process.env.STORAGE_PROVIDER = "local";
  const { buildApp } = await import("../../src/app.ts");
  const { config } = await import("../../src/config.ts");
  config.devAuth = true;
  config.production = false;
  config.smtpHost = "";
  config.emailKey = "";
  config.emailFrom = "";
  config.openaiKey = "";
  config.geocodingKey = "";
  config.googleMapsKey = "";
  config.googleClientId = "";
  config.googleSecret = "";
  config.admins = ["profile-admin@example.test"];
  const db = createDb(databaseUrl());
  let app: ReturnType<typeof buildApp>["app"] | undefined;
  context.after(async () => {
    if (app) await app.close();
    assert.match(schema, /^uk_test_[a-f0-9]{16}$/);
    assert.ok(upload.startsWith(path.resolve(".test-uploads") + path.sep));
    try {
      await db.execute(sql.raw(`DROP SCHEMA IF EXISTS ${schema} CASCADE`));
    } finally {
      await db.$client.end();
      await rm(upload, { recursive: true, force: true });
    }
  });
  await db.execute(sql.raw(`CREATE SCHEMA ${schema}`));
  await db.execute(sql.raw(`SET search_path TO ${schema}`));
  const migrations = fileURLToPath(new URL("../../../../packages/db/drizzle/", import.meta.url));
  for (const name of (await readdir(migrations))
    .filter(
      (file) =>
        file.endsWith(".sql") &&
        Number.parseInt(file, 10) <= (options.throughMigration ?? Infinity),
    )
    .sort())
    for (const statement of (await readFile(path.join(migrations, name), "utf8")).split(
      "--> statement-breakpoint",
    ))
      if (statement.trim())
        await db.execute(sql.raw(statement.replaceAll('"public".', `"${schema}".`)));
  const built = buildApp({ database: db, logger: false });
  app = built.app;
  await built.ready;
  const service = app;
  // Model separate browser clients, while keeping raw call() rate-limit tests on one IP.
  const clientAddresses = new Map<string, string>();
  let nextClient = 1;
  async function call(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    url: string,
    body?: unknown,
    cookie?: string,
    clientAddress?: string,
  ) {
    const response = await service.inject({
      method,
      url,
      remoteAddress: clientAddress ?? clientAddresses.get(cookie ?? "") ?? "127.0.0.1",
      headers: { "x-city": "pune", ...(cookie ? { cookie } : {}) },
      ...(body !== undefined ? { payload: body as Record<string, unknown> } : {}),
    });
    return { response, status: response.statusCode, body: response.json() };
  }
  async function login(email: string) {
    const clientAddress = `192.0.2.${nextClient++}`;
    const requested = await call("POST", "/auth/request", { email }, undefined, clientAddress);
    assert.equal(requested.status, 200, requested.response.body);
    const verified = await call(
      "POST",
      "/auth/verify",
      {
        email,
        code: requested.body.data.devCode,
      },
      undefined,
      clientAddress,
    );
    assert.equal(verified.status, 200, verified.response.body);
    const cookie = `uk_session=${verified.response.cookies.find((cookie) => cookie.name === "uk_session")!.value}`;
    clientAddresses.set(cookie, clientAddress);
    return cookie;
  }
  async function uploadImage(cookie: string) {
    const image = await sharp({
      create: { width: 60, height: 60, channels: 3, background: "#285d46" },
    })
      .png()
      .toBuffer();
    const boundary = "profile-fixture-photo";
    const response = await service.inject({
      method: "POST",
      url: "/media",
      headers: { cookie, "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="avatar.png"\r\nContent-Type: image/png\r\n\r\n`,
        ),
        image,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]),
    });
    assert.equal(response.statusCode, 201, response.body);
    return response.json().data.key as string;
  }
  async function editOrganisation(slug: string, changes: Record<string, unknown>, cookie: string) {
    const snapshot = await call("GET", `/workspace/${slug}/profile`, undefined, cookie);
    return call(
      "PATCH",
      `/organisations/${slug}`,
      { expectedRevision: snapshot.body.data?.revision ?? 1, ...changes },
      cookie,
    );
  }
  async function editProfile(changes: Record<string, unknown>, cookie?: string) {
    const snapshot = cookie ? await call("GET", "/me", undefined, cookie) : null;
    return call(
      "PATCH",
      "/me/profile",
      { expectedRevision: snapshot?.body.data?.user?.profile.revision ?? 1, ...changes },
      cookie,
    );
  }
  async function reviewOrganisation(
    slug: string,
    changes: Record<string, unknown>,
    cookie: string,
  ) {
    const queue = await call("GET", "/admin", undefined, cookie);
    const current = queue.body.data?.organisations.find(
      (org: { slug: string }) => org.slug === slug,
    );
    return call(
      "POST",
      `/admin/organisations/${slug}/review`,
      { expectedRevision: current?.review_revision ?? 0, ...changes },
      cookie,
    );
  }
  return {
    app: service,
    db,
    call,
    login,
    uploadImage,
    editOrganisation,
    editProfile,
    reviewOrganisation,
    uploadRoot: upload,
  };
}
