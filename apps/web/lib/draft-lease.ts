// A lock lasts for this document, including navigation through client routes.
// Reloads release it; duplicated tabs must claim a different saved record.
let lease: Promise<string> | null = null;
let release: (() => void) | undefined;

export function claimDraftId(preferred: string | null): Promise<string> {
  if (lease) return lease;
  lease = acquire(preferred).catch((error) => {
    lease = null;
    throw error;
  });
  return lease;
}
async function acquire(preferred: string | null) {
  if (!navigator.locks)
    throw new Error(
      "Safe draft storage is unavailable in this browser. Your current form is still available.",
    );
  async function tryId(id: string) {
    return new Promise<string | null>((resolve, reject) => {
      void navigator.locks
        .request(`urbankind-report:${id}`, { ifAvailable: true }, async (lock) => {
          if (!lock) {
            resolve(null);
            return;
          }
          await new Promise<void>((unlock) => {
            release = unlock;
            window.addEventListener(
              "pagehide",
              () => {
                lease = null;
                release?.();
                release = undefined;
              },
              { once: true },
            );
            resolve(id);
          });
        })
        .catch(reject);
    });
  }
  if (preferred) {
    const id = await tryId(preferred);
    if (id) return id;
  }
  const id = await tryId(crypto.randomUUID());
  if (!id) throw new Error("Could not reserve a separate draft. Please try saving again.");
  return id;
}
