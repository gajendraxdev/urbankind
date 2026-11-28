import type { Database } from "@urbankind/db";
import { sql } from "drizzle-orm";
import { query } from "../domain.ts";
import { putImage, removeImage } from "./storage.ts";

const maxPhotoBytes = 2_000_000;

/** Only accept Google's image CDN, never arbitrary URLs or redirect destinations. */
export function googlePhotoUrl(value: unknown): URL | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      /^lh\d+\.googleusercontent\.com$/.test(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
      ? url
      : null;
  } catch {
    return null;
  }
}

async function downloadPhoto(url: URL, fetcher: typeof fetch) {
  const response = await fetcher(url, {
    redirect: "error",
    signal: AbortSignal.timeout(4000),
    headers: { Accept: "image/jpeg,image/png,image/webp" },
  });
  if (!response.ok || !response.body) throw new Error("Photo unavailable");
  const reader = response.body.getReader();
  try {
    if (Number(response.headers.get("content-length")) > maxPhotoBytes)
      throw new Error("Photo too large");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxPhotoBytes) throw new Error("Photo too large");
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Best-effort import after verified Google authentication. Manual choices always win. */
export async function importGoogleProfilePhoto(
  db: Database,
  userId: string,
  picture: unknown,
  fetcher: typeof fetch = fetch,
): Promise<"imported" | "skipped" | "unavailable"> {
  const url = googlePhotoUrl(picture);
  if (!url) return "skipped";
  let stored: Awaited<ReturnType<typeof putImage>> | undefined;
  try {
    const [profile] = await query<{ avatar_key: string; avatar_source: string }>(
      db,
      sql`SELECT avatar_key,avatar_source FROM profiles WHERE user_id=${userId}`,
    );
    if (!profile || profile.avatar_key || profile.avatar_source) return "skipped";
    const bytes = await downloadPhoto(url, fetcher);
    stored = await putImage(bytes, "avatars");
    const image = stored;
    const imported = await db.transaction(async (tx) => {
      // Register even a race-losing import so normal orphan cleanup can reclaim it.
      await tx.execute(
        sql`INSERT INTO media(key,owner_id,mime,size,provider,variant_version) VALUES(${image.key},${userId},${image.mime},${image.size},${image.provider},${image.variantVersion})`,
      );
      const changed = await query(
        tx,
        sql`UPDATE profiles SET avatar_key=${image.key},avatar_source='google',revision=revision+1 WHERE user_id=${userId} AND avatar_key='' AND avatar_source='' RETURNING user_id`,
      );
      return changed.length > 0;
    });
    return imported ? "imported" : "skipped";
  } catch {
    if (stored) await removeImage(stored.key, stored.provider).catch(() => {});
    return "unavailable";
  }
}
