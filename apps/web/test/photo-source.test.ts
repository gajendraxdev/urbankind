import test from "node:test";
import assert from "node:assert/strict";
import { photoSource, responsivePhoto } from "../lib/photo-source.ts";
import { bundledPhotoWidths } from "../lib/bundled-image-versions.ts";

test("prepared image sizes retain their original association and authenticated uploads stay protected", () => {
  assert.match(
    photoSource("/media/park.jpg", "thumb"),
    /^\/media\/park\.thumb-[a-f0-9]{12}\.webp$/,
  );
  const upload = `/media/community/${"a".repeat(32)}.jpg`;
  assert.equal(photoSource(upload, "thumb"), upload + "?size=thumb");
  assert.equal(photoSource(upload, "card"), upload + "?size=card");
  assert.equal(photoSource("blob:local-preview", "thumb"), "blob:local-preview");
  assert.equal(
    photoSource("https://example.test/photo.jpg", "thumb"),
    "https://example.test/photo.jpg",
  );
  assert.equal(photoSource("/media/demo-v3/logo-001.svg", "thumb"), "/media/demo-v3/logo-001.svg");
});

test("responsive cards use actual encoded widths and preserve authorised uploaded image URLs", () => {
  const src = "/media/park.jpg";
  const result = responsivePhoto(src, "card", "580px");
  assert.equal(result.sizes, "580px");
  assert.ok(
    result.srcSet?.includes(`${photoSource(src, "card")} ${bundledPhotoWidths[src].card}w`),
  );
  assert.ok(
    result.srcSet?.includes(`${photoSource(src, "detail")} ${bundledPhotoWidths[src].detail}w`),
  );
  const portrait = Object.entries(bundledPhotoWidths).find(
    ([, width]) => width.card < 300 && width.detail > width.card,
  )!;
  assert.ok(portrait);
  assert.ok(
    responsivePhoto(portrait[0], "card", "580px").srcSet?.includes(` ${portrait[1].card}w`),
  );
  const upload = `/media/community/${"a".repeat(32)}.jpg`;
  assert.deepEqual(responsivePhoto(upload, "detail", "580px"), { src: upload + "?size=detail" });
  assert.deepEqual(responsivePhoto(upload, "card", "128px"), { src: upload + "?size=card" });
  assert.deepEqual(responsivePhoto(upload, "thumb", "64px"), { src: upload + "?size=thumb" });
  assert.deepEqual(responsivePhoto("/brand.svg", "card", "580px"), { src: "/brand.svg" });
});
