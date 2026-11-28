import test from "node:test";
import assert from "node:assert/strict";
import { subscribeMembershipRefresh } from "../lib/membership-refresh.ts";

function environment() {
  const windowEvents = new EventTarget(),
    document = Object.assign(new EventTarget(), { hidden: false });
  let pulse: (() => void) | null = null,
    cleared = 0;
  const window = {
    addEventListener: windowEvents.addEventListener.bind(windowEvents),
    removeEventListener: windowEvents.removeEventListener.bind(windowEvents),
    setInterval: ((handler: () => void, delay: number) => {
      assert.equal(delay, 20_000);
      pulse = handler;
      return 1;
    }) as Window["setInterval"],
    clearInterval: ((id: number) => {
      assert.equal(id, 1);
      cleared++;
      pulse = null;
    }) as Window["clearInterval"],
  };
  return {
    host: { window, document },
    fire: (name: string) => windowEvents.dispatchEvent(new Event(name)),
    tick: () => pulse?.(),
    timers: () => (pulse ? 1 : 0),
    cleared: () => cleared,
  };
}
test("membership refresh handles remote changes, visibility, reconnect and cleanup", () => {
  const env = environment();
  let reads = 0;
  const stop = subscribeMembershipRefresh(() => reads++, true, env.host);
  env.tick();
  env.fire("focus");
  env.fire("online");
  assert.equal(reads, 3);
  env.host.document.hidden = true;
  env.tick();
  env.fire("focus");
  env.host.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(reads, 3);
  env.host.document.hidden = false;
  env.host.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(reads, 4);
  stop();
  env.tick();
  env.fire("focus");
  env.fire("online");
  env.host.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(reads, 4);
  assert.equal(env.cleared(), 1);
});
test("paged membership history refreshes on return without polling every loaded page", () => {
  const env = environment();
  let reads = 0;
  const stop = subscribeMembershipRefresh(() => reads++, false, env.host);
  assert.equal(env.timers(), 0);
  env.fire("focus");
  assert.equal(reads, 1);
  stop();
  assert.equal(env.cleared(), 0);
});
