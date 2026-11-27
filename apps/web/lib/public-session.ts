import type { Me } from "./types.ts";

/** Public presentation may degrade to visitor mode; it never authorises a private action. */
export async function resolvePublicViewer(hasSession: boolean, load: () => Promise<Me>) {
  if (!hasSession) return null;
  try {
    return (await load()).user ?? null;
  } catch {
    // The client provider exposes account retry, while public content stays available.
    return null;
  }
}
