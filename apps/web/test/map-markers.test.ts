import test from "node:test";
import assert from "node:assert/strict";
import { clusterLabel, clusterReports, pinTone, clusterTone } from "../lib/map-markers.ts";
import type { Issue } from "../lib/types.ts";

function report(slug: string, lat = 19.076, lng = 72.8777): Issue {
  return {
    slug,
    lat,
    lng,
    publicationStatus: "published",
    title: "A civic report",
    status: "reported",
    statusLabel: "Reported",
    severity: "medium",
  } as Issue;
}

test("cluster priority considers every report regardless of list order", () => {
  const resolved = { ...report("resolved"), status: "verified_resolved" };
  const urgent = { ...report("urgent"), severity: "high" };
  const open = report("open");
  for (const reports of [
    [resolved, urgent],
    [urgent, resolved],
  ])
    assert.equal(clusterTone(clusterReports(reports, 12)[0]), "urgent");
  assert.equal(clusterTone(clusterReports([resolved, open], 12)[0]), "open");
  assert.equal(
    clusterTone(clusterReports([resolved, { ...resolved, slug: "another" }], 12)[0]),
    "resolved",
  );
});

test("nearby reports group at low zoom and separate at street zoom without losing records", () => {
  const reports = [report("one"), report("two", 19.077, 72.8787)];
  const low = clusterReports(reports, 5);
  assert.equal(low.length, 1);
  assert.equal(clusterLabel(low[0]), "2 community reports. Show reports.");
  const high = clusterReports(reports, 20);
  assert.equal(high.length, 2);
  assert.deepEqual(high.flatMap((group) => group.issues.map((issue) => issue.slug)).sort(), [
    "one",
    "two",
  ]);
});

test("coincident coordinates retain every report even at maximum zoom", () => {
  const reports = Array.from({ length: 60 }, (_, i) => report(`report-${i}`));
  const groups = clusterReports(reports, 22);
  assert.equal(groups.length, 1);
  assert.equal(new Set(groups[0].issues.map((issue) => issue.slug)).size, 60);
});

test("unpublished reports and invalid coordinates never produce public markers", () => {
  const groups = clusterReports(
    [
      report("valid"),
      { ...report("pending"), publicationStatus: "pending" },
      { ...report("review"), publicationStatus: "review" },
      report("nan", NaN),
      report("outside", 91),
      report("outside-longitude", 20, 181),
    ],
    12,
  );
  assert.deepEqual(
    groups.flatMap((group) => group.issues.map((issue) => issue.slug)),
    ["valid"],
  );
});

test("polar coordinates stay finite and resolved/high-priority pins have distinct status", () => {
  const groups = clusterReports([report("north", 90), report("south", -90)], 12);
  assert.equal(groups.length, 2);
  assert.ok(groups.every((group) => Number.isFinite(group.lat) && Number.isFinite(group.lng)));
  assert.equal(
    pinTone({ ...report("resolved"), status: "verified_resolved", severity: "high" }),
    "resolved",
  );
  assert.equal(pinTone({ ...report("urgent"), severity: "high" }), "urgent");
  assert.equal(pinTone(report("open")), "open");
});
