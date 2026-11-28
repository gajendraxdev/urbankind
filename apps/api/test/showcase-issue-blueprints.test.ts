import test from "node:test";
import assert from "node:assert/strict";
import { needsQualifiedAuthority } from "@urbankind/shared";
import {
  showcaseIssueBlueprints,
  showcaseIssueCategoryCounts,
  showcaseIssueCounts,
} from "../src/services/showcase-issue-blueprints.ts";

test("showcase issue plan preserves agreed counts and community-action eligibility", () => {
  const rows = showcaseIssueBlueprints();
  assert.equal(rows.length, 180);
  const statuses: Record<string, number> = {};
  const categories: Record<string, number> = {};
  for (const [index, issue] of rows.entries()) {
    assert.equal(issue.index, index);
    statuses[issue.status] = (statuses[issue.status] ?? 0) + 1;
    categories[issue.category] = (categories[issue.category] ?? 0) + 1;
    if (issue.status !== "reported") {
      assert.equal(needsQualifiedAuthority(issue.category), false);
      assert.ok(["waste", "parks"].includes(issue.category));
    }
  }
  assert.deepEqual(statuses, showcaseIssueCounts);
  assert.deepEqual(categories, showcaseIssueCategoryCounts);
  assert.equal(
    rows.filter((issue) =>
      ["resolution_submitted", "verified_resolved", "reopened"].includes(issue.status),
    ).length,
    55,
  );
  assert.deepEqual(showcaseIssueBlueprints(), rows);
});
