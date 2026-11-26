import test from "node:test";
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import sharp from "sharp";

test("image processing and local storage boundaries", async (t) => {
  const directory = path.resolve(`.test-uploads/storage_${randomBytes(8).toString("hex")}`);
  process.env.UPLOAD_ROOT = directory;
  process.env.STORAGE_PROVIDER = "local";
  const { putImage, getImage, removeImage } = await import("../src/services/storage.ts");
  try {
    await t.test("normalizes orientation, dimensions and metadata", async () => {
      const source = await sharp({
        create: { width: 2000, height: 1000, channels: 3, background: "#446e4d" },
      })
        .withMetadata({ orientation: 6, exif: { IFD0: { Copyright: "Synthetic test metadata" } } })
        .png()
        .toBuffer();
      const result = await putImage(source);
      assert.equal(result.mime, "image/jpeg");
      const bytes = await getImage(result.key),
        metadata = await sharp(bytes).metadata();
      assert.equal(metadata.format, "jpeg");
      assert.ok(metadata.width! <= 1800 && metadata.height! <= 1800);
      assert.equal(metadata.exif, undefined);
      assert.equal(metadata.orientation, undefined);
      await removeImage(result.key);
    });
    await t.test("rejects forged image headers and oversized input", async () => {
      const forged = Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        Buffer.from("not an image"),
      ]);
      await assert.rejects(
        () => putImage(forged),
        (e) => e instanceof Error && "statusCode" in e && e.statusCode === 415,
      );
      await assert.rejects(
        () => putImage(Buffer.alloc(5_000_001)),
        (e) => e instanceof Error && "statusCode" in e && e.statusCode === 413,
      );
    });
    await t.test("rejects path traversal before reading files", async () => {
      await assert.rejects(
        () => getImage("../../.env"),
        (e) => e instanceof Error && "statusCode" in e && e.statusCode === 400,
      );
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
