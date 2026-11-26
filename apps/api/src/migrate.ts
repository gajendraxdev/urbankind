// Compiled into the release. Production migrations do not need drizzle-kit,
// TypeScript, pnpm or a workspace checkout on the server.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";
import { createDb } from "@urbankind/db";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const settings = process.argv[2] ? parseEnv(readFileSync(process.argv[2], "utf8")) : process.env;
if (!settings.DATABASE_URL) throw new Error("DATABASE_URL is required for migrations.");
const db = createDb(settings.DATABASE_URL);
try {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../migrations/", import.meta.url)),
  });
  console.log("Database migrations applied.");
} catch (error) {
  const code =
    error && typeof error === "object" && "code" in error ? error.code : "migration_error";
  console.error(`Database migration failed (${code}). Inspect the database/server logs.`);
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
