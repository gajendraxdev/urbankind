import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFile, unlink, mkdir, rmdir } from "node:fs/promises";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { imageVariantKey, variantNames } from "../src/services/image-variants.ts";

test("legacy variant backfill is bounded, resumable and preserves media ownership and bytes", async (t) => {
  const f = await civicFixture(t);
  const owner = await f.login("legacy-variant-owner@example.test");
  const key = await f.uploadImage(owner);
  const before = await readFile(path.join(f.uploadRoot, key));
  await f.db.execute(sql`UPDATE media SET variant_version=0 WHERE key=${key}`);
  const legacy = await f.app.inject({
    method: "GET",
    url: `/media/${key}?size=thumb`,
    headers: { cookie: owner },
  });
  assert.equal(legacy.statusCode, 200);
  assert.match(String(legacy.headers["content-type"]), /^image\/jpeg/);
  assert.deepEqual(legacy.rawPayload, before, "Missing legacy variants fall back to the original.");
  const { backfillMediaVariants } = await import("../src/services/media-variant-backfill.ts");
  const first = await backfillMediaVariants(f.db, { limit: 1 });
  assert.equal(first.completed, 1);
  assert.equal(first.failed, 0);
  assert.equal(first.nextCursor, key);
  const [row] = await f.db.execute(sql`SELECT * FROM media WHERE key=${key}`);
  assert.equal(row.owner_id, "legacy-variant-owner@example.test");
  assert.equal(row.variant_version, 1);
  assert.deepEqual(await readFile(path.join(f.uploadRoot, key)), before);
  for (const size of variantNames) {
    const metadata = await sharp(
      await readFile(path.join(f.uploadRoot, imageVariantKey(key, size))),
    ).metadata();
    assert.ok(metadata.width! <= 60 && metadata.height! <= 60, "Do not upscale small originals.");
  }
  assert.equal(
    (await backfillMediaVariants(f.db)).attempted,
    0,
    "Ready images are not re-encoded.",
  );
  const blocked = path.join(f.uploadRoot, imageVariantKey(key, "card"));
  await unlink(blocked);
  await mkdir(blocked);
  await f.db.execute(sql`UPDATE media SET variant_version=0 WHERE key=${key}`);
  const partial = await backfillMediaVariants(f.db, { limit: 1 });
  assert.equal(partial.failed, 1);
  assert.equal(
    (await f.db.execute(sql`SELECT variant_version FROM media WHERE key=${key}`))[0]
      .variant_version,
    0,
    "Partial writes cannot advertise ready derivatives.",
  );
  assert.deepEqual(await readFile(path.join(f.uploadRoot, key)), before);
  await assert.rejects(readFile(path.join(f.uploadRoot, imageVariantKey(key, "thumb"))));
  await rmdir(blocked);
  assert.equal((await backfillMediaVariants(f.db, { limit: 1 })).completed, 1);
  const missingKey = "community/00000000000000000000000000000001.jpg";
  await f.db.execute(
    sql`INSERT INTO media(key,owner_id,mime,size,provider) VALUES(${missingKey},'legacy-variant-owner@example.test','image/jpeg',100,'local')`,
  );
  const failed = await backfillMediaVariants(f.db, { limit: 1 });
  assert.equal(failed.failed, 1);
  assert.equal(
    (await f.db.execute(sql`SELECT variant_version FROM media WHERE key=${missingKey}`))[0]
      .variant_version,
    0,
  );
  assert.deepEqual(await readFile(path.join(f.uploadRoot, key)), before);
});
