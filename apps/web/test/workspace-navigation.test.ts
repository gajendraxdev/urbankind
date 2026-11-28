import test from "node:test";
import assert from "node:assert/strict";
import { workspaceHref, workspaceSelection } from "../lib/workspace-navigation.ts";
const groups = [
  { slug: "neighbours", role: "owner", kind: "collective" },
  { slug: "authority", role: "member", kind: "government" },
];
const selection = (href: string) => workspaceSelection(groups, href.split("?")[1]);

test("Team, Overview and the Team shortcut follow navigation, including return visits", () => {
  const team = workspaceHref("neighbours", "Team"),
    overview = workspaceHref("neighbours", "Overview");
  assert.equal(selection(team).tab, "Team");
  assert.equal(selection(overview).tab, "Overview");
  assert.notEqual(team, overview);
  assert.equal(selection(team).tab, "Team");
  // Back/forward reuses URL state rather than an independent, stale tab state.
  assert.equal(selection(overview).tab, "Overview");
  assert.equal(selection(team).tab, "Team");
});
test("workspace bookmarks respect current membership and allowed sections", () => {
  assert.equal(selection(workspaceHref("authority", "Team")).tab, "Team");
  assert.equal(selection(workspaceHref("authority", "Profile")).tab, "Authority");
  assert.equal(selection(workspaceHref("unknown", "Profile")).selected, "neighbours");
  assert.equal(workspaceSelection([], "organisation=neighbours&section=Team").selected, "");
  const lostOwner = workspaceSelection(
    [{ ...groups[0], role: "member" }],
    "organisation=neighbours&section=Profile",
  );
  assert.equal(lostOwner.tab, "Overview");
  assert.deepEqual(lostOwner.options, ["Overview", "Team"]);
});
