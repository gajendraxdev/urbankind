import test from "node:test";
import assert from "node:assert/strict";
import { photoSource } from "../lib/photo-source.ts";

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
