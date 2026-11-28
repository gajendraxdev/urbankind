import { sql, type SQL } from "drizzle-orm";
import type { Database } from "@urbankind/db";
import { query } from "../domain.ts";
import { badRequest } from "../errors.ts";
import { hasPublicComment } from "./public-comment-authors.ts";
export async function ownedMedia(
  app: { db: Pick<Database, "execute"> },
  userId: string,
  key: string,
) {
  if (!key) return null;
  const [found] = await query(
    app.db,
    sql`SELECT key FROM media WHERE key=${key} AND owner_id=${userId} AND NOT deleting FOR SHARE`,
  );
  if (!found) throw badRequest("Upload an image from your account first.");
  return key;
}

export function mediaReferences(key: string | SQL, publicOnly = false) {
  const legacyPath = typeof key === "string" ? `/uploads/${key}` : sql`('/uploads/' || ${key})`;
  return sql`(
    EXISTS(SELECT 1 FROM issues WHERE (photo_url IN (${key},${legacyPath}) OR after_photo_url IN (${key},${legacyPath})) ${publicOnly ? sql`AND publication_status='published'` : sql``})
    OR EXISTS(SELECT 1 FROM missions WHERE photo_url IN (${key},${legacyPath}) OR completion_photo IN (${key},${legacyPath}))
    OR EXISTS(SELECT 1 FROM organisations WHERE cover_url IN (${key},${legacyPath}) OR logo_url=${key})
    OR EXISTS(SELECT 1 FROM posts WHERE photo_url IN (${key},${legacyPath}))
    OR EXISTS(SELECT 1 FROM authority_updates u JOIN authority_assignments a ON a.id=u.assignment_id JOIN issues i ON i.id=a.issue_id WHERE u.photo_key=${key} ${publicOnly ? sql`AND i.publication_status='published'` : sql``})
    OR EXISTS(SELECT 1 FROM profiles avatar_profile WHERE avatar_profile.avatar_key=${key} ${publicOnly ? sql`AND (avatar_profile.visibility='public' OR ${hasPublicComment(sql`avatar_profile.user_id`)})` : sql``})
  )`;
}

export async function readableMedia(
  db: Pick<Database, "execute">,
  key: string,
  viewerId: string,
  admin = false,
) {
  const published = mediaReferences(key, true);
  const reviewable = sql`${admin} AND EXISTS(SELECT 1 FROM issues WHERE photo_url IN (${key},${`/uploads/${key}`}) OR after_photo_url IN (${key},${`/uploads/${key}`}))`;
  const [image] = await query<{ mime: string; provider: string; variant_version: number }>(
    db,
    sql`
    SELECT mime,provider,variant_version FROM media WHERE key=${key} AND NOT deleting AND (owner_id=${viewerId} OR ${published} OR (${reviewable}))
  `,
  );
  if (image) return image;
  // Older processed local images predate media ownership records. Retain them
  // only when an existing public civic record actually references the image.
  const [legacy] = await query(
    db,
    sql`
    SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM media WHERE key=${key}) AND (${published} OR (${reviewable}))
  `,
  );
  return legacy ? { mime: "image/jpeg", provider: "local", variant_version: 0 } : null;
}
