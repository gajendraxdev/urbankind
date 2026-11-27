const store = "drafts";
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("urbankind", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function draftValue<T = unknown>(key: string, value?: T | null): Promise<T | null> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, value === undefined ? "readonly" : "readwrite"),
      table = tx.objectStore(store),
      req =
        value === undefined
          ? table.get(key)
          : value === null
            ? table.delete(key)
            : table.put(value, key);
    let result: T | null = null;
    req.onsuccess = () => {
      result = value === undefined ? (req.result ?? null) : (value ?? null);
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      db.close();
      resolve(result);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error("Could not save your photo draft."));
    };
  });
}

// Read compatibility for drafts created before text and photo were stored together.
export function draftPhoto(key: string, photo?: Blob | null) {
  return draftValue<Blob>(key, photo);
}

export async function pruneReportDrafts(cutoff: number) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite"),
      cursor = tx.objectStore(store).openCursor();
    cursor.onsuccess = () => {
      const entry = cursor.result;
      if (!entry) return;
      if (
        String(entry.key).startsWith("report:") &&
        typeof entry.value?.savedAt === "number" &&
        entry.value.savedAt < cutoff
      )
        entry.delete();
      entry.continue();
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error("Draft cleanup failed."));
    };
  });
}
