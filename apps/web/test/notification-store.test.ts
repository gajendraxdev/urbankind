import test from "node:test";
import assert from "node:assert/strict";
import { NotificationStore, type NotificationPage } from "../lib/notification-store.ts";
import { ApiError } from "../lib/api.ts";
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function page(id = 1, count = 1): NotificationPage {
  return {
    latestId: id,
    unreadCount: count,
    notifications: [
      {
        id,
        title: "Update",
        href: "/city",
        kind: "activity",
        read: false,
        created_at: new Date().toISOString(),
      },
    ],
  };
}

test("badge uses the full unread count, refresh deduplicates and transient failures preserve it", async () => {
  let calls = 0,
    fail = false;
  const store = new NotificationStore(async () => {
    calls++;
    if (fail) throw new Error("Offline");
    return page(80, 75);
  });
  store.setUser("one");
  const first = store.refresh();
  assert.equal(first, store.refresh());
  await first;
  assert.equal(calls, 1);
  assert.equal(store.getSnapshot().unreadCount, 75);
  fail = true;
  await store.refresh();
  assert.equal(store.getSnapshot().unreadCount, 75);
  assert.ok(store.getSnapshot().error);
});
test("late polls cannot overwrite a read mutation or expose another account", async () => {
  const poll = deferred<NotificationPage>();
  let calls = 0;
  const store = new NotificationStore(async (path, init) => {
    if (init?.method === "POST") return { unreadCount: 0 };
    calls++;
    return calls === 1 ? poll.promise : { ...page(), unreadCount: 0 };
  });
  store.setUser("one");
  const pending = store.refresh();
  await Promise.resolve();
  await store.markRead(1);
  poll.resolve(page());
  await pending;
  assert.equal(store.getSnapshot().unreadCount, 0);
  const late = deferred<NotificationPage>();
  const isolated = new NotificationStore(() => late.promise);
  isolated.setUser("one");
  const old = isolated.refresh();
  await Promise.resolve();
  isolated.setUser("two");
  late.resolve(page(9, 9));
  await old;
  assert.equal(isolated.getSnapshot().owner, "two");
  assert.equal(isolated.getSnapshot().unreadCount, 0);
});
test("mark-all captures the observed watermark and preserves later arrivals", async () => {
  let data = page(2, 2);
  const bodies: unknown[] = [];
  const store = new NotificationStore(async (_path, init) => {
    if (init?.method === "POST") {
      bodies.push(JSON.parse(String(init.body)));
      data = page(3, 1);
      return { unreadCount: 1, throughId: 2 };
    }
    return data;
  });
  store.setUser("one");
  await store.markAllRead();
  assert.equal(bodies.length, 0);
  await store.refresh();
  await store.markAllRead();
  assert.deepEqual(bodies, [{ throughId: 2 }]);
  assert.equal(store.getSnapshot().unreadCount, 1);
  assert.equal(store.getSnapshot().notifications[0].read, false);
});
test("failed read requests retain unread state and expired sessions clear old private data", async () => {
  let failure: Error | null = null;
  const store = new NotificationStore(async () => {
    if (failure) throw failure;
    return page();
  });
  store.setUser("one");
  await store.refresh();
  failure = new Error("Offline");
  await assert.rejects(store.markRead(1));
  assert.equal(store.getSnapshot().unreadCount, 1);
  assert.equal(store.getSnapshot().notifications[0].read, false);
  failure = new ApiError(401, "unauthorized", "Sign in");
  await store.refresh();
  assert.equal(store.getSnapshot().unreadCount, 0);
  assert.deepEqual(store.getSnapshot().notifications, []);
});
test("an old mutation cannot block or overwrite a new account, even after switching back", async () => {
  const mutation = deferred<unknown>();
  let posts = 0;
  const store = new NotificationStore(async (_path, init) => {
    if (init?.method === "POST") {
      posts++;
      return mutation.promise;
    }
    return page(5, 5);
  });
  store.setUser("one");
  await store.refresh();
  const old = store.markRead(1);
  const queued = store.markRead(2);
  await Promise.resolve();
  await Promise.resolve();
  store.setUser("two");
  await store.refresh();
  assert.equal(store.getSnapshot().unreadCount, 5);
  store.setUser("one");
  await store.refresh();
  mutation.resolve({ unreadCount: 0 });
  await Promise.all([old, queued]);
  assert.equal(posts, 1);
  assert.equal(store.getSnapshot().unreadCount, 5);
});
