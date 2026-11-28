// Validate the committed asset manifest without network requests or database access.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { showcaseAssets } from "../apps/api/src/services/showcase-assets.ts";

const sharp = createRequire(new URL("../apps/api/package.json", import.meta.url))("sharp");
const root = new URL("../apps/web/public/media/demo-v3/", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("sources.json", root), "utf8"));
const byFile = new Map(manifest.map((entry) => [entry.file, entry]));
assert.equal(byFile.size, manifest.length, "Manifest file names must be unique");
const groups = {
  "issue-roads": 20,
  "issue-waste": 67,
  "issue-flooding": 10,
  "issue-lighting": 10,
  "issue-access": 10,
  "issue-parks": 63,
  outcome: 55,
  event: 48,
  organisation: 17,
  post: 45,
};
const photoHashes = new Set(),
  remoteHashes = new Set();
for (const [category, target] of Object.entries(groups)) {
  const items = manifest.filter((entry) => entry.category === category);
  assert.equal(items.length, target, `${category} count`);
  for (const entry of items) {
    assert.equal(entry.type, "photograph");
    assert.match(entry.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.ok(entry.author && entry.license && entry.licenseUrl, `${entry.file} attribution`);
    assert.equal(photoHashes.has(entry.sha256), false, `${entry.file} duplicate optimized image`);
    assert.equal(remoteHashes.has(entry.remoteSha1), false, `${entry.file} duplicate source image`);
    photoHashes.add(entry.sha256);
    remoteHashes.add(entry.remoteSha1);
    const bytes = await readFile(new URL(entry.file, root));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256);
    assert.ok(bytes.length <= 50 * 1024, `${entry.file} exceeds 50 KiB`);
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.format, "jpeg");
    assert.ok(metadata.width <= 768 && metadata.height <= 640);
    assert.equal(metadata.exif, undefined, `${entry.file} retains EXIF`);
  }
}
const paths = [
  ...Object.values(showcaseAssets.issues).flat(),
  ...showcaseAssets.outcomes,
  ...showcaseAssets.missions,
  ...showcaseAssets.covers,
  ...showcaseAssets.posts,
  ...showcaseAssets.avatars,
  ...showcaseAssets.logos,
];
assert.equal(paths.length, 415);
assert.equal(new Set(paths).size, paths.length, "No photo or avatar can be assigned twice");
assert.equal(showcaseAssets.avatars.length, 60);
assert.equal(showcaseAssets.logos.length, 10);
for (const path of paths) {
  assert.match(path, /^\/media\/demo-v3\/[a-z0-9-]+\.(jpg|svg)$/);
  const file = path.split("/").at(-1),
    entry = byFile.get(file);
  assert.ok(entry, `${path} missing provenance`);
  const bytes = await readFile(new URL(file, root));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256);
}
assert.equal(
  new Set(paths.map((path) => byFile.get(path.split("/").at(-1)).sha256)).size,
  paths.length,
);
console.log(
  `Validated ${photoHashes.size} distinct licensed photographs and 70 distinct original illustrations (415 assignable assets).`,
);
