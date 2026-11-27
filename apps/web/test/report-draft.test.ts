import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  saveReportDraft,
  loadReportDraft,
  clearReportDraft,
  forkReportDraft,
  type DraftStorage,
  type ReportDraft,
} from "../lib/report-draft.ts";
import { authPageHref, postOnboardingDestination } from "@urbankind/shared";

const partial: ReportDraft = {
  lat: 18.52,
  lng: 73.85,
  title: "",
  summary: "",
  category: "",
  severity: "medium",
  neighbourhood: "",
  address: "",
};
const leases = new WeakMap<Map<string, unknown>, Set<string>>();
function tab(records = new Map<string, unknown>()) {
  const pointers = new Map<string, string>();
  const locks = leases.get(records) ?? new Set<string>();
  leases.set(records, locks);
  let owned: string | null = null;
  const adapter: DraftStorage = {
    pointer: {
      getItem: (key) => pointers.get(key) ?? null,
      setItem: (key, value) => {
        pointers.set(key, value);
      },
      removeItem: (key) => {
        pointers.delete(key);
      },
    },
    read: async (key) => records.get(key),
    write: async (key, value) => {
      records.set(key, value);
    },
    remove: async (key) => {
      records.delete(key);
    },
    claim: async (preferred) => {
      if (owned) return owned;
      owned = preferred && !locks.has(preferred) ? preferred : randomUUID();
      locks.add(owned);
      return owned;
    },
    prune: async (cutoff) => {
      for (const [key, value] of records) {
        const record = value as { savedAt?: number };
        if (
          key.startsWith("report:") &&
          typeof record.savedAt === "number" &&
          record.savedAt < cutoff
        )
          records.delete(key);
      }
    },
    now: () => 1000000000,
  };
  return {
    adapter,
    pointers,
    records,
    release: () => {
      if (owned) locks.delete(owned);
      owned = null;
    },
  };
}
test("unfinished drafts can be saved without a photo and restored with their original fields", async () => {
  const { adapter } = tab();
  await saveReportDraft(partial, null, adapter);
  assert.deepEqual((await loadReportDraft(adapter))?.draft, partial);
  assert.equal((await loadReportDraft(adapter))?.photo, null);
});
test("two tabs sharing IndexedDB keep each report paired with its own photo", async () => {
  const a = tab(),
    b = tab(a.records);
  await saveReportDraft({ ...partial, title: "First draft" }, new Blob(["green"]), a.adapter);
  await saveReportDraft({ ...partial, title: "Second draft" }, new Blob(["blue"]), b.adapter);
  const first = await loadReportDraft(a.adapter),
    second = await loadReportDraft(b.adapter);
  assert.equal(first?.draft.title, "First draft");
  assert.equal(await first?.photo?.text(), "green");
  assert.equal(second?.draft.title, "Second draft");
  assert.equal(await second?.photo?.text(), "blue");
  await clearReportDraft(a.adapter);
  assert.equal(await loadReportDraft(a.adapter), null);
  assert.equal((await loadReportDraft(b.adapter))?.draft.title, "Second draft");
});
test("duplicated tabs claim independent records without extending draft expiry", async () => {
  const a = tab(),
    b = tab(a.records);
  const original = await saveReportDraft(
    { ...partial, title: "Copied draft" },
    new Blob(["shared"]),
    a.adapter,
  );
  for (const [key, value] of a.pointers) b.pointers.set(key, value);
  const copied = await loadReportDraft(b.adapter);
  const forked = await forkReportDraft(copied!, b.adapter);
  assert.notEqual(forked.id, original.id);
  assert.equal(forked.savedAt, original.savedAt);
  await clearReportDraft(a.adapter);
  assert.equal((await loadReportDraft(b.adapter))?.draft.title, "Copied draft");
  assert.equal(await (await loadReportDraft(b.adapter))?.photo?.text(), "shared");
});
test("failed storage writes and failed pointer updates preserve the last saved draft", async () => {
  const { adapter, records } = tab();
  await saveReportDraft({ ...partial, title: "Keep me" }, null, adapter);
  await assert.rejects(
    saveReportDraft(partial, null, {
      ...adapter,
      write: async () => {
        throw Error("Quota");
      },
    }),
  );
  await assert.rejects(
    saveReportDraft(partial, null, {
      ...adapter,
      pointer: {
        ...adapter.pointer,
        setItem: () => {
          throw Error("Storage denied");
        },
      },
      claim: async () => randomUUID(),
    }),
  );
  assert.equal((await loadReportDraft(adapter))?.draft.title, "Keep me");
  assert.equal(records.size, 1);
});
test("clearing after a failed duplicated-tab claim does not delete the source draft", async () => {
  const a = tab(),
    b = tab(a.records);
  await saveReportDraft(
    { ...partial, title: "Original saved draft" },
    new Blob(["source"]),
    a.adapter,
  );
  for (const [key, value] of a.pointers) b.pointers.set(key, value);
  const record = await loadReportDraft(b.adapter);
  await assert.rejects(
    forkReportDraft(record!, {
      ...b.adapter,
      write: async () => {
        throw Error("Quota");
      },
    }),
  );
  await clearReportDraft(b.adapter);
  assert.equal((await loadReportDraft(a.adapter))?.draft.title, "Original saved draft");
  assert.equal(a.records.size, 1);
  assert.equal(await loadReportDraft(b.adapter), null);
});
test("repeated saves and reloads retain one record and clear removes it", async () => {
  const first = tab();
  for (let i = 0; i < 10; i++)
    await saveReportDraft(
      { ...partial, title: `Version ${i}` },
      new Blob([`photo ${i}`]),
      first.adapter,
    );
  assert.equal(first.records.size, 1);
  first.release();
  const reloaded = tab(first.records);
  for (const [key, value] of first.pointers) reloaded.pointers.set(key, value);
  for (let i = 0; i < 10; i++)
    await forkReportDraft((await loadReportDraft(reloaded.adapter))!, reloaded.adapter);
  assert.equal(first.records.size, 1);
  assert.equal((await loadReportDraft(reloaded.adapter))?.draft.title, "Version 9");
  await clearReportDraft(reloaded.adapter);
  assert.equal(first.records.size, 0);
});
test("expired records are removed before a quota-limited write without deleting fresh drafts", async () => {
  const first = tab(),
    second = tab(first.records);
  await saveReportDraft(partial, new Blob(["expired"]), first.adapter);
  const later = first.adapter.now() + 8 * 86400000;
  await saveReportDraft({ ...partial, title: "Keep another tab" }, null, {
    ...second.adapter,
    now: () => later,
  });
  first.records.set("report:expired", { savedAt: 0, photo: new Blob(["old"]) });
  let writes = 0;
  await saveReportDraft({ ...partial, title: "New version" }, null, {
    ...first.adapter,
    now: () => later,
    write: async (key, value) => {
      writes++;
      if (first.records.size >= 2 && !first.records.has(key)) throw Error("Quota");
      first.records.set(key, value);
    },
  });
  assert.equal(writes, 1);
  assert.equal(first.records.size, 2);
  assert.equal(
    (await loadReportDraft({ ...second.adapter, now: () => later }))?.draft.title,
    "Keep another tab",
  );
});
test("expired or corrupt records cannot silently populate a report", async () => {
  const { adapter, records, pointers } = tab();
  const record = await saveReportDraft(partial, null, adapter);
  assert.equal(
    await loadReportDraft({ ...adapter, now: () => record.savedAt + 8 * 86400000 }),
    null,
  );
  assert.equal(records.size, 0);
  pointers.set("uk-report-draft-ref", "corrupt");
  await assert.rejects(loadReportDraft(adapter));
  await clearReportDraft(adapter);
  pointers.set("uk-report-draft", '{"lat":"bad"}');
  await assert.rejects(loadReportDraft(adapter));
  await clearReportDraft(adapter);
  records.set("report", new Blob(["orphan"]));
  assert.equal(await loadReportDraft(adapter), null);
});
test("legacy drafts restore with a review flag and invalid details are refused", async () => {
  const { adapter, pointers, records } = tab();
  pointers.set("uk-report-draft", JSON.stringify(partial));
  records.set("report", new Blob(["legacy"]));
  assert.equal((await loadReportDraft(adapter))?.legacy, true);
  assert.equal(await (await loadReportDraft(adapter))?.photo?.text(), "legacy");
  for (const change of [
    { lat: NaN },
    { lng: 181 },
    { category: "invalid" },
    { title: "x".repeat(91) },
  ])
    await assert.rejects(saveReportDraft({ ...partial, ...change }, null, adapter));
});
test("authentication switches and organisation onboarding preserve a saved action safely", () => {
  assert.equal(authPageHref("/login", "/report"), "/login?next=%2Freport");
  assert.equal(
    authPageHref("/signup", "/missions?scope=everywhere"),
    "/signup?next=%2Fmissions%3Fscope%3Deverywhere",
  );
  assert.equal(postOnboardingDestination("organisation", "/report"), "/report");
  assert.equal(postOnboardingDestination("organisation", "/city"), "/organisations/new");
  for (const next of [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\nmalformed",
  ]) {
    assert.equal(authPageHref("/login", next), "/login");
    assert.equal(postOnboardingDestination("citizen", next), "/city");
  }
});
