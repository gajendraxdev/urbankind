import test from "node:test";
import assert from "node:assert/strict";
import {
  donationAmount,
  DonationRequestKey,
  checkoutRecord,
  SupportOperation,
  supportLoginHref,
  supportSettingsSnapshot,
} from "../features/support/support-model.ts";
import type { DonationOrder } from "@urbankind/shared";

test("support amount accepts whole rupees within checkout limits", () => {
  assert.equal(donationAmount("100"), 100);
  assert.equal(donationAmount(50_000), 50_000);
  for (const value of ["", null, undefined, "not an amount", 99, 50_001, 100.5, Infinity]) {
    assert.equal(donationAmount(value), null);
  }
});

const order = (status: DonationOrder["status"]): DonationOrder => ({
  id: "order",
  kind: "organisation",
  slug: "care",
  title: "Care",
  organisation: { slug: "care", name: "Care" },
  amount: 500,
  currency: "INR",
  status,
  mode: "mock",
  createdAt: "2026-11-28T00:00:00Z",
  expiresAt: "2026-11-28T00:30:00Z",
  donorName: "Supporter",
  canManage: true,
});

test("a fresh terminal read replaces pending reconciliation and access loss hides all snapshots", () => {
  const pending = order("pending"),
    completed = order("succeeded");
  assert.equal(checkoutRecord(completed, pending), completed);
  assert.equal(checkoutRecord(order("expired"), pending)?.status, "expired");
  assert.equal(checkoutRecord(pending, completed), completed);
  assert.equal(checkoutRecord(completed, completed, true), null);
});

test("abandoned account or order requests cannot modify or unlock a newer operation", () => {
  const operation = new SupportOperation();
  const abandoned = operation.begin("alice:order-1")!;
  assert.equal(operation.begin("alice:order-1"), null);
  assert.equal(operation.current(abandoned, "bob:order-2"), false);
  const current = operation.begin("bob:order-2")!;
  assert.equal(operation.finish(abandoned, "bob:order-2"), false);
  assert.equal(operation.current(current, "bob:order-2"), true);
  operation.reset();
  assert.equal(operation.current(current, "bob:order-2"), false);
  const returned = operation.begin("alice:order-1")!;
  assert.equal(operation.current(abandoned, "alice:order-1"), false);
  assert.equal(operation.finish(returned, "alice:order-1"), true);
});

test("sign-in recovery keeps the selected organisation and workspace tab", () => {
  const path = "/workspace?organisation=care&section=Support";
  assert.equal(
    new URL(
      supportLoginHref("/workspace", "organisation=care&section=Support"),
      "https://test.invalid",
    ).searchParams.get("next"),
    path,
  );
});

test("background settings revisions preserve an edit snapshot until explicit reload or account change", () => {
  const first = { enabled: false, message: "Original", revision: 1 },
    updated = { enabled: true, message: "Updated elsewhere", revision: 2 };
  const snapshot = supportSettingsSnapshot(null, "alice:care", first);
  assert.equal(supportSettingsSnapshot(snapshot, "alice:care", updated), snapshot);
  assert.equal(supportSettingsSnapshot(snapshot, "alice:care", updated, true).settings, updated);
  assert.equal(supportSettingsSnapshot(snapshot, "bob:care", updated).settings, updated);
});

test("network retries retain the order key while a changed account, recipient or amount gets a new key", () => {
  let count = 0;
  const request = new DonationRequestKey(() => `request-${++count}`);
  const first = request.for("alice", "organisation", "care", 500);
  assert.equal(request.for("alice", "organisation", "care", 500), first);
  assert.notEqual(request.for("alice", "organisation", "care", 1000), first);
  const amountKey = request.for("alice", "organisation", "care", 1000);
  assert.notEqual(request.for("bob", "organisation", "care", 1000), amountKey);
  const accountKey = request.for("bob", "organisation", "care", 1000);
  assert.notEqual(request.for("bob", "mission", "care", 1000), accountKey);
  const purposeKey = request.for("bob", "mission", "care", 1000);
  assert.notEqual(request.for("bob", "mission", "another", 1000), purposeKey);
});
