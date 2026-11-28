import test from "node:test";
import assert from "node:assert/strict";
import { SupportRead } from "../features/support/support-read.ts";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("a delayed checkout read cannot restore private data after access is denied", async () => {
  const reads = new SupportRead();
  let displayed: string | null = "previous checkout";
  const old = reads.begin(),
    response = deferred<string>();
  // Model a transport that delivers its response even after cancellation.
  const finished = response.promise.then((record) => {
    if (reads.accepts(old)) displayed = record;
  });
  reads.invalidate();
  displayed = null;
  assert.equal(old.signal.aborted, true);
  response.resolve("private checkout from the expired session");
  await finished;
  assert.equal(displayed, null);

  const fresh = reads.begin();
  assert.equal(reads.accepts(fresh), true);
  assert.equal(reads.accepts(old), false);
  if (reads.accepts(fresh)) displayed = "fresh authorised checkout";
  assert.equal(displayed, "fresh authorised checkout");
});

test("abandoned read cleanup cannot finish or cancel a newer account's request", () => {
  const reads = new SupportRead();
  const old = reads.begin(),
    current = reads.begin();
  assert.equal(old.signal.aborted, true);
  assert.equal(reads.finish(old), false);
  assert.equal(reads.accepts(current), true);
  assert.equal(reads.finish(current), true);
  assert.equal(reads.accepts(current), false);
});
