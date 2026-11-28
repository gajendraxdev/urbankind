import test from "node:test";
import assert from "node:assert/strict";
import type { ReportMapPage } from "@urbankind/shared";
import { mapResults } from "../lib/map-results.ts";

test("map refreshes retain the last successful results until a matching response arrives", () => {
  const bootstrap: ReportMapPage = {
    issues: [
      {
        slug: "initial",
        title: "Initial",
        category: "waste",
        categoryLabel: "Waste",
        severity: "low",
        status: "reported",
        statusLabel: "Reported",
        neighbourhood: "Central",
        lat: 18.52,
        lng: 73.85,
        photo: null,
        city: "pune",
        publicationStatus: "published",
      },
    ],
    total: 1,
    limit: 200,
    truncated: false,
    bounds: null,
  };
  const first = mapResults(bootstrap, "area-a", null);
  assert.equal(first.data, bootstrap);
  assert.equal(first.refreshing, true);
  const empty = { ...bootstrap, issues: [], total: 0 };
  const success = { request: "area-a", data: empty };
  assert.deepEqual(mapResults(bootstrap, "area-a", success), { data: empty, refreshing: false });
  const pending = mapResults(bootstrap, "area-b", success);
  assert.equal(
    pending.data,
    empty,
    "A genuine empty result is also retained after a later failure.",
  );
  assert.equal(pending.refreshing, true);
  const populated = { request: "area-c", data: bootstrap };
  assert.equal(
    mapResults(bootstrap, "area-d", populated).data,
    populated.data,
    "A pending/failed area keeps previous pins.",
  );
});
