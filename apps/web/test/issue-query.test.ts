import test from "node:test";
import assert from "node:assert/strict";
import { issueFilters, issueMapQuery, setIssueFilters } from "../lib/issue-query.ts";

test("map scope retains custom city identities without depending on loaded city metadata", () => {
  assert.equal(issueMapQuery("", "new-community"), "city=new-community");
  assert.equal(
    issueMapQuery("state=resolved&before=old", "new-community"),
    "state=resolved&city=new-community",
  );
  assert.equal(issueMapQuery("scope=everywhere", "new-community"), "scope=everywhere");
  assert.equal(
    issueMapQuery("city=selected-community", "fallback-city"),
    "city=selected-community",
  );
  assert.equal(issueMapQuery(""), "");
});

test("issue URL filters preserve discovery scope and reset pagination", () => {
  const params = new URLSearchParams("scope=everywhere&before=old-report");
  const filters = issueFilters({ category: "roads", state: "open", q: "  Side Street  " });
  const next = setIssueFilters(params, filters);
  assert.equal(next.get("scope"), "everywhere");
  assert.equal(next.get("q"), "Side Street");
  assert.equal(next.get("category"), "roads");
  assert.equal(next.has("before"), false);
  assert.equal(params.get("before"), "old-report");
  assert.equal(setIssueFilters(next, issueFilters({})).toString(), "scope=everywhere");
  assert.equal(setIssueFilters(next, issueFilters({ q: "all" })).get("q"), "all");
  assert.equal(issueFilters({ q: ["one", "two"] }).q, "");
  assert.deepEqual(issueFilters({ category: "invalid", state: "invalid" }), {
    category: "all",
    state: "all",
    q: "",
  });
});
