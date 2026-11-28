import test from "node:test";
import assert from "node:assert/strict";
import { mapViewport, viewportQuery } from "../lib/map-viewport.ts";

test("map SDK viewport normalization preserves dateline bounds and whole-world coverage", () => {
  assert.deepEqual(mapViewport({ south: -100, north: 100, west: -190, east: -170 }), {
    south: -90,
    north: 90,
    west: 170,
    east: -170,
  });
  assert.deepEqual(mapViewport({ south: -90, north: 90, west: -270, east: 270 }), {
    south: -90,
    north: 90,
    west: -180,
    east: 180,
  });
  assert.equal(mapViewport({ south: 10, north: 0, west: 0, east: 10 }), null);
  assert.equal(mapViewport({ south: 0, north: 1, west: NaN, east: 10 }), null);
  assert.equal(mapViewport({ south: 0, north: 1, west: Infinity, east: 10 }), null);
});

test("viewport request retains selected scope and filters instead of broadening discovery", () => {
  const params = new URLSearchParams(
    viewportQuery("city=custom-city&state=resolved&category=waste&q=garden", {
      south: 1,
      west: 2,
      north: 3,
      east: 4,
    }),
  );
  assert.equal(params.get("city"), "custom-city");
  assert.equal(params.get("state"), "resolved");
  assert.equal(params.get("category"), "waste");
  assert.equal(params.get("q"), "garden");
  assert.equal(params.get("scope"), null);
  assert.equal(params.get("south"), "1");
  assert.equal(params.get("east"), "4");
});
