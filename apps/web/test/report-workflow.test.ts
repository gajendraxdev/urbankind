import test from "node:test";
import assert from "node:assert/strict";
import { initialReportLocation, reportLocationReducer } from "../lib/report-location.ts";
import { requestReportSuggestion, suggestionChanges } from "../lib/report-suggestion.ts";

test("restored location text survives the same pin but is cleared for a different location", () => {
  const restored = reportLocationReducer(initialReportLocation(18.52, 73.85), {
    type: "restore",
    lat: 18.52,
    lng: 73.85,
    address: "Manual park gate",
    neighbourhood: "Old neighbourhood",
  });
  const same = reportLocationReducer(restored, { type: "move", lat: 18.52, lng: 73.85 });
  assert.equal(same.address, "Manual park gate");
  const moved = reportLocationReducer(same, { type: "move", lat: 19.076, lng: 72.8777 });
  assert.equal(moved.address, "");
  assert.equal(moved.neighbourhood, "");
  assert.equal(
    reportLocationReducer(moved, {
      type: "resolved",
      lat: 18.52,
      lng: 73.85,
      address: "Old lookup",
      neighbourhood: "Old area",
    }),
    moved,
  );
  const updated = reportLocationReducer(moved, {
    type: "resolved",
    lat: 19.076,
    lng: 72.8777,
    address: "New street",
    neighbourhood: "New area",
  });
  assert.equal(updated.address, "New street");
  assert.equal(updated.neighbourhood, "New area");
});
test("place selection replaces stale fields while edits resist late geocoding", () => {
  const moved = reportLocationReducer(
    {
      ...initialReportLocation(18.52, 73.85),
      address: "Old gate",
      neighbourhood: "Old area",
      addressEdited: true,
      neighbourhoodEdited: true,
    },
    { type: "move", lat: 19.076, lng: 72.8777, address: "Search result street" },
  );
  assert.equal(moved.neighbourhood, "");
  const edited = reportLocationReducer(moved, {
    type: "neighbourhood",
    value: "My new neighbourhood",
  });
  const resolved = reportLocationReducer(edited, {
    type: "resolved",
    lat: 19.076,
    lng: 72.8777,
    address: "Automatic address",
    neighbourhood: "Automatic area",
  });
  assert.equal(resolved.address, "Search result street");
  assert.equal(resolved.neighbourhood, "My new neighbourhood");
});
const result = { title: "Suggested title", category: "parks", severity: "medium" };
test("optional suggestions time out even when transport ignores cancellation", async () => {
  let signal: AbortSignal | undefined;
  await assert.rejects(
    requestReportSuggestion(
      "A synthetic description",
      async (_text, current) => {
        signal = current;
        return new Promise(() => {});
      },
      new AbortController().signal,
      15,
    ),
    /took too long/,
  );
  assert.equal(signal?.aborted, true);
});
test("optional suggestions can be cancelled and subsequently retried", async () => {
  const controller = new AbortController();
  const pending = requestReportSuggestion(
    "A synthetic description",
    async () => new Promise(() => {}),
    controller.signal,
  );
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.deepEqual(
    await requestReportSuggestion(
      "A new description",
      async () => result,
      new AbortController().signal,
    ),
    result,
  );
});
test("late suggestions preserve manual metadata edits and ignore a changed description", () => {
  const before = { title: "", category: "", severity: "low", summary: "A synthetic description" };
  assert.deepEqual(
    suggestionChanges(
      before,
      { ...before, title: "My title", category: "roads", severity: "high" },
      result,
    ),
    {},
  );
  assert.equal(
    suggestionChanges(before, { ...before, summary: "A changed description" }, result),
    null,
  );
  assert.deepEqual(suggestionChanges(before, before, result), result);
});
