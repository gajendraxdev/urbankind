const store = "drafts";
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("urbankind", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function draftPhoto(city: string, photo?: Blob | null): Promise<Blob | null> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, photo === undefined ? "readonly" : "readwrite"),
      table = tx.objectStore(store),
      req =
        photo === undefined
          ? table.get(city)
          : photo === null
            ? table.delete(city)
            : table.put(photo, city);
    let result: Blob | null = null;
    req.onsuccess = () => {
      result = photo === undefined ? (req.result ?? null) : (photo ?? null);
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
