// Run only against the explicitly supplied deployment environment, in small batches.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import path from "node:path";

const args = process.argv.slice(2);
if (!args.includes("--confirm-variants"))
  throw new Error("Explicit --confirm-variants is required.");
const envFile = args.find((arg) => !arg.startsWith("--"));
if (!envFile) throw new Error("Pass the server environment file path.");
const settings = parseEnv(readFileSync(envFile, "utf8"));
if (!settings.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const expected = args.find((arg) => arg.startsWith("--expect-commit="))?.slice(16);
if (expected) {
  const manifest = JSON.parse(readFileSync(new URL("../../release.json", import.meta.url), "utf8"));
  if (!/^[a-f0-9]{40}$/.test(expected) || manifest.commit !== expected)
    throw new Error("Deploy the tested commit before preparing existing image variants.");
}
const limitText = args.find((arg) => arg.startsWith("--limit="))?.slice(8) ?? "20";
if (!/^[0-9]+$/.test(limitText)) throw new Error("Invalid image batch limit.");
const after = args.find((arg) => arg.startsWith("--after="))?.slice(8) ?? "";
for (const [key, value] of Object.entries(settings))
  if (/^(DATABASE_URL|STORAGE_PROVIDER|UPLOAD_ROOT|R2_[A-Z_]+|S3_[A-Z_]+)$/.test(key))
    process.env[key] = value;
process.env.UPLOAD_ROOT = path.resolve(
  settings.UPLOAD_ROOT ?? path.join(path.dirname(path.resolve(envFile)), "uploads"),
);
const { createDb } = await import("@urbankind/db");
const { backfillMediaVariants } = await import("./services/media-variant-backfill.ts");
const db = createDb(settings.DATABASE_URL);
try {
  const result = await backfillMediaVariants(db, { limit: Number(limitText), after });
  console.log(JSON.stringify(result));
  if (result.failed) process.exitCode = 1;
} catch {
  console.error("Image variant batch failed; no credentials are logged.");
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
