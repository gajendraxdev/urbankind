import { draftValue, pruneReportDrafts } from "./draft-store.ts";
import { categories, severities, validCoordinates } from "@urbankind/shared";
import { claimDraftId } from "./draft-lease.ts";

export type ReportDraft = {
  lat: number;
  lng: number;
  title: string;
  summary: string;
  category: string;
  severity: string;
  neighbourhood: string;
  address: string;
};
export type StoredReportDraft = {
  version: 1;
  id: string;
  savedAt: number;
  draft: ReportDraft;
  photo: Blob | null;
  legacy?: boolean;
};
export type DraftStorage = {
  pointer: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  read: (key: string) => Promise<unknown>;
  write: (key: string, value: StoredReportDraft) => Promise<unknown>;
  remove: (key: string) => Promise<unknown>;
  claim: (preferred: string | null) => Promise<string>;
  prune: (cutoff: number) => Promise<void>;
  now: () => number;
};
const pointerKey = "uk-report-draft-ref",
  legacyKey = "uk-report-draft";
const lifetime = 7 * 86400000;
function storage(): DraftStorage {
  return {
    pointer: sessionStorage,
    read: (key) => draftValue(key),
    write: (key, value) => draftValue(key, value),
    remove: (key) => draftValue(key, null),
    claim: claimDraftId,
    prune: pruneReportDrafts,
    now: () => Date.now(),
  };
}
export function validReportDraft(value: unknown): value is ReportDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Record<string, unknown>;
  return (
    validCoordinates(draft.lat as number, draft.lng as number) &&
    ["title", "summary", "category", "severity", "neighbourhood", "address"].every(
      (key) => typeof draft[key] === "string",
    ) &&
    (draft.title as string).length <= 90 &&
    (draft.summary as string).length <= 600 &&
    (draft.neighbourhood as string).length <= 60 &&
    (draft.address as string).length <= 120 &&
    (draft.category === "" || categories.includes(draft.category as (typeof categories)[number])) &&
    severities.includes(draft.severity as (typeof severities)[number])
  );
}
async function persistRecord(record: StoredReportDraft, store: DraftStorage) {
  const id = record.id;
  const previous = store.pointer.getItem(pointerKey);
  // Replacing one record is atomic: text and photo are committed together.
  await store.write(`report:${id}`, record);
  try {
    if (previous !== id) store.pointer.setItem(pointerKey, id);
  } catch (error) {
    await store.remove(`report:${id}`).catch(() => {});
    throw error;
  }
  try {
    store.pointer.removeItem(legacyKey);
  } catch {
    /* The new pointer is authoritative. */
  }
  return record;
}
export async function saveReportDraft(
  draft: ReportDraft,
  photo: Blob | null,
  adapter?: DraftStorage,
) {
  const store = adapter ?? storage();
  if (!validReportDraft(draft) || (photo !== null && !(photo instanceof Blob)))
    throw new Error("This draft could not be saved. Check its location and details.");
  const previous = store.pointer.getItem(pointerKey);
  const id = await store.claim(validId(previous) ? previous : null);
  await store.prune(store.now() - lifetime);
  const record = await persistRecord(
    { version: 1, id, savedAt: store.now(), draft: { ...draft }, photo },
    store,
  );
  return record;
}
export async function forkReportDraft(record: StoredReportDraft, adapter?: DraftStorage) {
  const store = adapter ?? storage();
  const id = await store.claim(record.id);
  if (id === record.id) return record;
  await store.prune(store.now() - lifetime);
  return persistRecord({ ...record, id }, store);
}
let preparing: Promise<void> | null = null;
export function prepareReportDraft() {
  // The root provider and report form may initialize together. Share the claim
  // so a delayed second initializer cannot rewrite a newly edited draft.
  if (!preparing)
    preparing = (async () => {
      const record = await loadReportDraft();
      if (record && !record.legacy) await forkReportDraft(record);
    })().finally(() => {
      preparing = null;
    });
  return preparing;
}
function validId(value: string | null): value is string {
  return !!value && /^[a-f0-9-]{36}$/i.test(value);
}
export async function loadReportDraft(adapter?: DraftStorage): Promise<StoredReportDraft | null> {
  const store = adapter ?? storage(),
    id = store.pointer.getItem(pointerKey);
  if (id) {
    if (!validId(id))
      throw new Error(
        "The saved draft reference is invalid. Clear the saved copy and start again.",
      );
    const record = (await store.read(`report:${id}`)) as Partial<StoredReportDraft> | null;
    if (
      !record ||
      record.version !== 1 ||
      record.id !== id ||
      !validReportDraft(record.draft) ||
      typeof record.savedAt !== "number" ||
      !Number.isFinite(record.savedAt) ||
      record.savedAt > store.now() ||
      (record.photo !== null && !(record.photo instanceof Blob))
    )
      throw new Error(
        "This saved draft could not be restored. Keep this page open and start a fresh draft.",
      );
    if (store.now() - record.savedAt > lifetime) {
      store.pointer.removeItem(pointerKey);
      await store.remove(`report:${id}`);
      return null;
    }
    return record as StoredReportDraft;
  }
  const legacy = store.pointer.getItem(legacyKey);
  if (!legacy) return null;
  let draft: unknown;
  try {
    draft = JSON.parse(legacy);
  } catch {
    throw new Error("The saved draft is damaged. Clear the saved copy and start again.");
  }
  if (!validReportDraft(draft))
    throw new Error("The saved draft has invalid details. Clear the saved copy and start again.");
  const photo = await store.read("report");
  return {
    version: 1,
    id: "legacy",
    savedAt: store.now(),
    draft,
    photo: photo instanceof Blob ? photo : null,
    legacy: true,
  };
}
export async function clearReportDraft(adapter?: DraftStorage) {
  const store = adapter ?? storage(),
    id = store.pointer.getItem(pointerKey);
  // A failed fork may still point at another tab's record. Remove that
  // reference without deleting the other tab's data.
  const owned = validId(id) ? await store.claim(id).catch(() => null) : null;
  store.pointer.removeItem(pointerKey);
  store.pointer.removeItem(legacyKey);
  if (id && owned === id) await store.remove(`report:${id}`);
  // A legacy photo may still belong to another tab; never restore it without its text.
}
