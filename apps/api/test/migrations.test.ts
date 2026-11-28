import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createDb, databaseUrl } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { databaseReady } from "../src/services/readiness.ts";

test(
  "the production migration journal creates a ready schema and reruns without changes",
  { timeout: 90000 },
  async () => {
    const schema = "uk_test_" + randomBytes(8).toString("hex");
    const directory = await mkdtemp(path.join(os.tmpdir(), "uk-migration-"));
    const source = new URL("../../../packages/db/drizzle/", import.meta.url);
    const db = createDb(databaseUrl());
    try {
      assert.match(schema, /^uk_test_[a-f0-9]{16}$/);
      await db.execute(sql.raw(`CREATE SCHEMA ${schema}`));
      await db.execute(sql.raw(`SET search_path TO ${schema}`));
      await mkdir(path.join(directory, "meta"));
      const journal = await readFile(new URL("meta/_journal.json", source), "utf8");
      await writeFile(path.join(directory, "meta/_journal.json"), journal);
      for (const file of (await readdir(source)).filter((name) => name.endsWith(".sql")))
        await writeFile(
          path.join(directory, file),
          (await readFile(new URL(file, source), "utf8")).replaceAll('"public".', `"${schema}".`),
        );
      // Run the same journal-based Drizzle migrator used by the compiled release.
      // Only schema qualifiers change so every object stays in this test's namespace.
      const settings = { migrationsFolder: directory, migrationsSchema: schema };
      await migrate(db, settings);
      await databaseReady(db);
      const ledger = () =>
        db.execute(sql.raw(`SELECT count(*)::int AS count FROM ${schema}.__drizzle_migrations`));
      assert.equal((await ledger())[0].count, JSON.parse(journal).entries.length);
      await db.execute(
        sql`INSERT INTO profiles(user_id,display_name) VALUES('migration@example.test','Migration fixture')`,
      );
      await db.execute(
        sql`INSERT INTO notifications(user_id,title,href) VALUES('migration@example.test','New update','/city')`,
      );
      assert.equal(
        (await db.execute(sql`SELECT count(*)::int AS count FROM notification_deliveries`))[0]
          .count,
        1,
      );
      await migrate(db, settings);
      await databaseReady(db);
      assert.equal((await ledger())[0].count, JSON.parse(journal).entries.length);
      assert.equal(
        (await db.execute(sql`SELECT count(*)::int AS count FROM notification_deliveries`))[0]
          .count,
        1,
      );
    } finally {
      assert.match(schema, /^uk_test_[a-f0-9]{16}$/);
      try {
        await db.execute(sql.raw(`DROP SCHEMA IF EXISTS ${schema} CASCADE`));
      } finally {
        await db.$client.end();
      }
      assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
      assert.match(path.basename(directory), /^uk-migration-/);
      await rm(directory, { recursive: true, force: true });
    }
  },
);
