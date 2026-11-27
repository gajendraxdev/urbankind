import test from "node:test";
import assert from "node:assert/strict";
import { readCollectionWindow } from "../lib/collection-window.ts";

test("refresh keeps the older loaded boundary and updates a mutated record", async () => {
  const calls: (number | null)[] = [];
  const result = await readCollectionWindow(
    async (cursor) => {
      calls.push(cursor);
      return cursor === null
        ? {
            items: [
              { id: 5, status: "open" },
              { id: 4, status: "open" },
            ],
            total: 5,
            nextCursor: 4,
          }
        : {
            items: [
              { id: 3, status: "withdrawn" },
              { id: 2, status: "open" },
            ],
            total: 5,
            nextCursor: 2,
          };
    },
    2,
    (item) => item.id,
  );
  assert.deepEqual(calls, [null, 4]);
  assert.deepEqual(
    result.items.map((item) => item.id),
    [5, 4, 3, 2],
  );
  assert.equal(result.items.find((item) => item.id === 3)?.status, "withdrawn");
  assert.equal(result.nextCursor, 2);
});

test("a fully loaded collection remains fully loaded after refresh and new arrivals", async () => {
  const result = await readCollectionWindow(
    async (cursor) =>
      cursor === null
        ? { items: [{ id: 4 }, { id: 3 }], total: 4, nextCursor: 3 }
        : { items: [{ id: 2 }, { id: 1 }], total: 4, nextCursor: null },
    null,
    (item) => item.id,
  );
  assert.deepEqual(
    result.items.map((item) => item.id),
    [4, 3, 2, 1],
  );
  assert.equal(result.nextCursor, null);
});

test("server refresh seeds the first page without discarding older pages", async () => {
  const calls: (number | null)[] = [];
  const result = await readCollectionWindow(
    async (cursor) => {
      calls.push(cursor);
      return { items: [{ id: 3 }, { id: 2 }, { id: 1 }], total: 5, nextCursor: null };
    },
    null,
    (item) => item.id,
    { items: [{ id: 5 }, { id: 4 }, { id: 3 }], total: 5, nextCursor: 3 },
  );
  assert.deepEqual(calls, [3]);
  assert.deepEqual(
    result.items.map((item) => item.id),
    [5, 4, 3, 2, 1],
  );
});

test("failed or non-advancing refreshes do not produce a partial replacement", async () => {
  await assert.rejects(
    readCollectionWindow(
      async (cursor) => {
        if (cursor) throw new Error("Unavailable");
        return { items: [3, 2], total: 3, nextCursor: 2 };
      },
      null,
      (item) => item,
    ),
    /Unavailable/,
  );
  await assert.rejects(
    readCollectionWindow(
      async () => ({ items: [3, 2], total: 3, nextCursor: 2 }),
      null,
      (item) => item,
    ),
    /refresh/,
  );
});
