import test from "node:test";
import assert from "node:assert/strict";
import { authorityReviewState } from "../lib/authority-status.ts";

test("external authority approval updates status without granting handling to stale scope details", () => {
  const application = { status: "pending", services: "Unsaved service scope draft" };
  const loaded = { application, approved: false };
  const state = authorityReviewState({ status: "verified", verified: true }, loaded);
  assert.equal(state.status, "verified");
  assert.equal(state.changed, true);
  assert.equal(state.canHandle, false);
  assert.equal(state.showFeedback, false);
  assert.deepEqual(application, { status: "pending", services: "Unsaved service scope draft" });
  const refreshed = authorityReviewState(
    { status: "verified", verified: true },
    { application: { status: "approved" }, approved: true },
  );
  assert.equal(refreshed.changed, false);
  assert.equal(refreshed.canHandle, true);
});

test("authority revocation and resubmission immediately hide handling and old review feedback", () => {
  const loaded = { application: { status: "approved" }, approved: true };
  for (const status of ["pending", "rejected", "unverified"]) {
    const state = authorityReviewState({ status, verified: false }, loaded);
    assert.equal(state.status, status);
    assert.equal(state.changed, true);
    assert.equal(state.canHandle, false);
    assert.equal(state.showFeedback, false);
  }
});

test("new and invalidated authorities do not request an endless reload or fabricate approval", () => {
  const current = { status: "unverified", verified: false };
  for (const application of [null, { status: "approved" }]) {
    const state = authorityReviewState(current, { application, approved: false });
    assert.equal(state.changed, false);
    assert.equal(state.canHandle, false);
  }
  assert.equal(
    authorityReviewState(current, { application: { status: "approved" }, approved: false })
      .showFeedback,
    false,
  );
  const rejected = authorityReviewState(
    { status: "rejected", verified: false },
    { application: { status: "rejected" }, approved: false },
  );
  assert.equal(rejected.changed, false);
  assert.equal(rejected.showFeedback, true);
});
