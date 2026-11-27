import test from "node:test";
import assert from "node:assert/strict";
import { resolvePublicViewer } from "../lib/public-session.ts";
import type { Me } from "../lib/types.ts";

test("public pages do not look up absent sessions or infer identity from a cookie", async () => {
  let calls = 0;
  const load = async () => {
    calls++;
    return { user: null };
  };
  assert.equal(await resolvePublicViewer(false, load), null);
  assert.equal(calls, 0);
  assert.equal(await resolvePublicViewer(true, load), null);
  assert.equal(calls, 1);
});

test("verified identity is preserved while unavailable account checks degrade to visitor presentation", async () => {
  const user = { id: "fixture-account", name: "Neighbour", admin: false } as NonNullable<
    Me["user"]
  >;
  assert.equal(await resolvePublicViewer(true, async () => ({ user })), user);
  for (const error of [
    Object.assign(new Error("Expired session"), { status: 401 }),
    Object.assign(new Error("Account service unavailable"), { status: 503 }),
    new DOMException("Request timed out", "TimeoutError"),
  ])
    assert.equal(
      await resolvePublicViewer(true, async () => {
        throw error;
      }),
      null,
    );
});
