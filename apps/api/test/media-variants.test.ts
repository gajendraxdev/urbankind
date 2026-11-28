import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readdir } from "node:fs/promises";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { imageVariantKey, variantNames } from "../src/services/image-variants.ts";

test("owned image variants preserve evidence and inherit current parent authorization", async (t) => {
  const f = await civicFixture(t);
  const owner = await f.login("variant-owner@example.test");
  const other = await f.login("variant-reader@example.test");
  const { putImage, getImage, removeImage } = await import("../src/services/storage.ts");
  const source = await sharp({
    create: { width: 2000, height: 1000, channels: 3, background: "#375f42" },
  })
    .withMetadata({ exif: { IFD0: { Copyright: "Synthetic metadata" } } })
    .png()
    .toBuffer();
  const image = await putImage(source, "reports");
  await f.db.execute(
    sql`INSERT INTO media(key,owner_id,mime,size,provider,variant_version) VALUES(${image.key},'variant-owner@example.test',${image.mime},${image.size},${image.provider},${image.variantVersion})`,
  );
  const original = await getImage(image.key);
  const read = (size: string, cookie?: string) =>
    f.app.inject({
      method: "GET",
      url: `/media/${image.key}?size=${size}`,
      headers: cookie ? { cookie } : {},
    });
  for (const [size, max] of Object.entries({ thumb: 128, card: 384, detail: 1600 })) {
    const response = await read(size, owner);
    assert.equal(response.statusCode, 200, response.body);
    assert.match(String(response.headers["content-type"]), /^image\/webp/);
    assert.equal(response.headers["cache-control"], "private,no-store");
    const metadata = await sharp(response.rawPayload).metadata();
    assert.ok(metadata.width! <= max && metadata.height! <= max);
    assert.equal(metadata.width! / metadata.height!, 2, "Preserve the full evidence frame.");
    assert.equal(metadata.exif, undefined);
    assert.equal((await read(size)).statusCode, 404);
    assert.equal((await read(size, other)).statusCode, 404);
    assert.equal(
      (
        await f.app.inject({
          method: "GET",
          url: `/media/${imageVariantKey(image.key, size as "thumb")}`,
        })
      ).statusCode,
      400,
      "Physical derivative paths cannot bypass their parent access check.",
    );
  }
  assert.equal((await read("original", owner)).statusCode, 400);
  await f.db.execute(
    sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status) VALUES('variant-report','Shared garden issue','A synthetic published issue for thumbnail access.','waste','low','reported','Central','Garden entrance',18.52,73.85,'pune',${image.key},'Neighbour','published')`,
  );
  assert.equal((await read("thumb")).statusCode, 200);
  await f.db.execute(
    sql`UPDATE issues SET publication_status='review' WHERE slug='variant-report'`,
  );
  assert.equal(
    (await read("thumb")).statusCode,
    404,
    "Revocation applies to thumbnails immediately.",
  );
  assert.deepEqual(
    await getImage(image.key),
    original,
    "Variants never replace the clear original.",
  );
  await removeImage(image.key);
  const files = await readdir(path.join(f.uploadRoot, "reports"));
  assert.equal(files.length, 0, "Deleting a parent also removes every sibling variant.");
});
