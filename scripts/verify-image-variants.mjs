// Offline verification: derivative bytes must belong to their preserved source image.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFile, readdir } from "node:fs/promises";
import { mediaVariantSizes } from "../packages/shared/src/media-variants.ts";
import { photoSource, responsivePhoto } from "../apps/web/lib/photo-source.ts";
import { bundledPhotoWidths } from "../apps/web/lib/bundled-image-versions.ts";

const sharp = createRequire(new URL("../apps/api/package.json", import.meta.url))("sharp");
const publicRoot = new URL("../apps/web/public/", import.meta.url);
const manifest = JSON.parse(
  await readFile(new URL("media/image-variants.json", publicRoot), "utf8"),
);
assert.equal(manifest.version, 1);
const present = [];
async function sourceFiles(directory, prefix = "/media/") {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory())
      await sourceFiles(new URL(entry.name + "/", directory), prefix + entry.name + "/");
    else if (
      /\.(jpg|jpeg|png|webp)$/i.test(entry.name) &&
      !/\.(thumb|card|detail)-[a-f0-9]{12}\.webp$/.test(entry.name)
    )
      present.push(prefix + entry.name);
  }
}
await sourceFiles(new URL("media/", publicRoot));
assert.deepEqual(
  Object.keys(manifest.images).sort(),
  present.sort(),
  "Every bundled raster needs prepared sizes",
);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
let checked = 0;
for (const [source, record] of Object.entries(manifest.images)) {
  assert.match(source, /^\/media\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:jpg|jpeg|png|webp)$/i);
  const original = await readFile(new URL(source.slice(1), publicRoot));
  assert.equal(digest(original), record.source.sha256, source + " original changed");
  for (const size of ["card", "detail"])
    assert.equal(bundledPhotoWidths[source][size], record.variants[size].width);
  assert.ok(responsivePhoto(source, "card", "580px").srcSet);
  for (const [size, max] of Object.entries(mediaVariantSizes)) {
    const variant = record.variants[size];
    assert.equal(photoSource(source, size), variant.src, source + " maps to the wrong sibling");
    const bytes = await readFile(new URL(variant.src.slice(1), publicRoot));
    assert.equal(bytes.length, variant.bytes);
    assert.equal(digest(bytes), variant.sha256);
    const meta = await sharp(bytes).metadata();
    assert.ok(meta.width <= max && meta.height <= max, source + " " + size + " dimensions");
    if (variant.src !== source) {
      assert.equal(meta.exif, undefined);
      assert.equal(meta.format, "webp");
      assert.equal(
        variant.src.slice(0, variant.src.lastIndexOf("/")),
        source.slice(0, source.lastIndexOf("/")),
      );
      assert.match(variant.src, new RegExp("\\." + size + "-[a-f0-9]{12}\\.webp$"));
      assert.ok(
        variant.src.endsWith(`-${variant.sha256.slice(0, 12)}.webp`),
        "Immutable image URL must hash the actual encoded bytes",
      );
    }
    checked++;
  }
}
assert.ok(Object.keys(manifest.images).length >= 444, "Missing bundled source images");
console.log(
  `Verified ${checked} image sizes against ${Object.keys(manifest.images).length} preserved sources.`,
);
