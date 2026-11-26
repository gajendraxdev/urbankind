// Opt-in browser fixture. Never loaded by the app or test runner.
import { randomBytes } from "node:crypto";
import { readFile, readdir, rm, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createDb, databaseUrl } from "@urbankind/db";
import { sql } from "drizzle-orm";
import sharp from "sharp";
if (process.env.PREVIEW_INTEGRATIONS !== "true")
  throw new Error("This fixture requires PREVIEW_INTEGRATIONS=true.");
const schema = `uk_test_${randomBytes(8).toString("hex")}`,
  upload = path.resolve(`.test-uploads/${schema}`);
process.env.UPLOAD_ROOT = upload;
process.env.STORAGE_PROVIDER = "r2";
process.env.R2_ENDPOINT = "http://127.0.0.1:9083/r2";
process.env.R2_BUCKET = "simulation-bucket";
process.env.R2_ACCESS_KEY_ID = "simulation-access";
process.env.R2_SECRET_ACCESS_KEY = "simulation-secret";
const { config } = await import("../src/config.ts"),
  { buildApp } = await import("../src/app.ts");
config.webOrigin = "http://127.0.0.1:3100";
config.devAuth = true;
config.production = false;
config.openaiKey = "simulation-key";
config.openaiBase = "http://127.0.0.1:9083/openai/v1";
config.openaiModel = "gpt-4.1-mini";
config.openaiModels = ["gpt-4.1-mini", "gpt-4.1"];
config.googleClientId = "";
config.googleSecret = "";
config.googleMapsKey = "";
config.geocodingKey = "";
config.smtpHost = "";
config.emailKey = "";
config.emailFrom = "";
config.admins = ["integration-preview@example.test"];
const db = createDb(databaseUrl());
await db.execute(sql.raw(`CREATE SCHEMA ${schema}`));
await db.execute(sql.raw(`SET search_path TO ${schema}`));
const folder = fileURLToPath(new URL("../../../packages/db/drizzle/", import.meta.url));
for (const name of (await readdir(folder)).filter((n) => n.endsWith(".sql")).sort())
  for (const statement of (await readFile(path.join(folder, name), "utf8")).split(
    "--> statement-breakpoint",
  ))
    if (statement.trim())
      await db.execute(sql.raw(statement.replaceAll('"public".', `"${schema}".`)));
await mkdir(upload, { recursive: true });
await sharp({ create: { width: 800, height: 600, channels: 3, background: "#658c54" } })
  .png()
  .toFile(path.join(upload, "preview.png"));
const built = buildApp({ database: db, logger: false });
await built.ready;
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await built.app.close();
  await db.execute(sql.raw(`DROP SCHEMA IF EXISTS ${schema} CASCADE`));
  await db.$client.end();
  await rm(upload, { recursive: true, force: true });
  console.log("Preview fixtures removed.");
  process.exit(0);
}
built.app.post("/__preview/stop", async (_request, reply) => {
  setTimeout(() => void close(), 100);
  return reply.data({ stopping: true });
});
process.on("SIGINT", () => void close());
process.on("SIGTERM", () => void close());
await built.app.listen({ host: "127.0.0.1", port: 4101 });
console.log(
  JSON.stringify({
    preview: "http://127.0.0.1:3100",
    schema,
    photo: path.join(upload, "preview.png"),
  }),
);
