import assert from "node:assert/strict";
import test from "node:test";
import {
  canManageOrganisation,
  discoveryEmptyContent,
  isUpcomingMission,
} from "../lib/discovery-content.ts";

test("upcoming missions exclude past, closed and unscheduled activities", () => {
  const now = Date.parse("2026-11-27T10:00:00Z");
  const startsAt = "2026-11-28T10:00:00Z";
  assert.equal(isUpcomingMission({ startsAt, status: "open" }, now), true);
  for (const status of ["completed", "cancelled", "closed"])
    assert.equal(isUpcomingMission({ startsAt, status }, now), false);
  for (const startsAt of [null, "invalid", "2026-11-26T10:00:00Z", "2026-11-27T10:00:00Z"])
    assert.equal(isUpcomingMission({ startsAt, status: "open" }, now), false);
});

test("the empty organisation directory offers organisation creation", () => {
  for (const local of [true, false])
    for (const manager of [true, false])
      assert.deepEqual(discoveryEmptyContent("organisations", local, manager).primary, {
        href: "/organisations/new",
        label: "Create organisation",
      });
});

test("publishing actions require an organisation owner or manager", () => {
  const publishingKinds = ["missions", "requests", "updates"] as const;
  for (const user of [
    null,
    undefined,
    { organisations: [] },
    { organisations: [{ role: "member" }] },
  ]) {
    assert.equal(canManageOrganisation(user), false);
    for (const kind of publishingKinds) {
      assert.equal(discoveryEmptyContent(kind, true, canManageOrganisation(user)).primary, null);
      assert.notEqual(
        discoveryEmptyContent(kind, false, canManageOrganisation(user)).primary?.href,
        "/workspace",
      );
    }
  }
  for (const role of ["owner", "admin"]) {
    const user = { organisations: [{ role: "member" }, { role }] };
    assert.equal(canManageOrganisation(user), true);
    for (const kind of publishingKinds)
      for (const local of [true, false])
        assert.equal(discoveryEmptyContent(kind, local, true).primary?.href, "/workspace");
  }
});

test("unrelated directories do not default to reporting an issue", () => {
  for (const kind of ["organisations", "missions", "requests", "updates"] as const)
    for (const local of [true, false])
      for (const manager of [true, false])
        assert.notEqual(discoveryEmptyContent(kind, local, manager).primary?.href, "/report");
  for (const kind of ["community", "reports"] as const)
    assert.equal(discoveryEmptyContent(kind, false, false).primary?.href, "/report");
});
