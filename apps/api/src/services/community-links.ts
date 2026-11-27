import { createHash } from "node:crypto";
import { canonicalCommunityUrl, externalLinksSchema, type ExternalLink } from "@urbankind/shared";
import { sql } from "drizzle-orm";
import { query } from "../domain.ts";
import { AppError, conflict, notFound } from "../errors.ts";
import type { Executor } from "./discussions.ts";
import type { Viewer } from "../app.ts";

export type LinkTargetKind = "profile_link" | "organisation_link";
export async function assertCommunityLinks(
  db: Executor,
  kind: LinkTargetKind,
  ref: string,
  links: ExternalLink[],
  website?: string | null,
) {
  const blocked = await query<{ url: string }>(
    db,
    sql`SELECT url FROM blocked_community_links WHERE target_kind=${kind} AND target_ref=${ref} AND active`,
  );
  if (
    [
      ...links.filter((link) => link.published).map((link) => link.url),
      ...(website ? [website] : []),
    ].some((url) => blocked.some((block) => block.url === canonicalCommunityUrl(url)))
  )
    throw conflict(
      "A link was disabled by moderation. Remove or replace the blocked destination before publishing it.",
    );
}
export async function reportableLink(
  db: Executor,
  kind: LinkTargetKind,
  ref: string,
  linkId: string,
  user: Viewer,
) {
  let row:
    { links: unknown; id: number | string; owner_id: string; visibility?: string } | undefined;
  if (kind === "profile_link")
    [row] = await query<{
      links: unknown;
      id: number | string;
      owner_id: string;
      visibility?: string;
    }>(
      db,
      sql`SELECT links,public_id::text AS id,user_id AS owner_id,visibility FROM profiles WHERE public_id::text=${ref} AND visibility='public' FOR SHARE`,
    );
  else
    [row] = await query<{
      links: unknown;
      id: number | string;
      owner_id: string;
      visibility?: string;
    }>(
      db,
      sql`SELECT links,id,owner_id FROM organisations WHERE slug=${ref} AND NOT demo FOR SHARE`,
    );
  if (!row) throw notFound("This link is unavailable.");
  const link = externalLinksSchema
    .parse(row.links)
    .find((link) => link.id === linkId && link.published);
  if (!link) throw notFound("This link is unavailable.");
  if (link.audience === "members") {
    const member =
      kind === "organisation_link"
        ? (
            await query(
              db,
              sql`SELECT 1 FROM organisation_members WHERE org_id=${Number(row.id)} AND user_id=${user.id}`,
            )
          ).length
        : false;
    if (!member) throw notFound("This link is unavailable.");
  }
  return link;
}
export async function blockCommunityLink(
  db: Executor,
  user: Viewer,
  kind: LinkTargetKind,
  ref: string,
  snapshot: string,
  note: string,
) {
  const canonical = canonicalCommunityUrl(snapshot);
  const digest = createHash("sha256").update(canonical).digest("hex");
  // Lock the profile before recording the block: profile edits take the same lock.
  const [row] =
    kind === "profile_link"
      ? await query<{ links: unknown; owner_id: string; website: string | null }>(
          db,
          sql`SELECT links,user_id AS owner_id,NULL::text AS website FROM profiles WHERE public_id::text=${ref} FOR UPDATE`,
        )
      : await query<{ links: unknown; owner_id: string; website: string | null }>(
          db,
          sql`SELECT links,owner_id,website FROM organisations WHERE slug=${ref} FOR UPDATE`,
        );
  if (!row) throw notFound("The link owner is no longer available.");
  const links = externalLinksSchema
    .parse(row.links)
    .map((link) =>
      canonicalCommunityUrl(link.url) === canonical ? { ...link, published: false } : link,
    );
  await db.execute(
    sql`INSERT INTO blocked_community_links(target_kind,target_ref,url,url_hash,reason) VALUES(${kind},${ref},${canonical},${digest},${note}) ON CONFLICT(target_kind,target_ref,url_hash) DO UPDATE SET active=true,reason=excluded.reason,revision=blocked_community_links.revision+1`,
  );
  if (kind === "profile_link")
    await db.execute(
      sql`UPDATE profiles SET links=${JSON.stringify(links)}::jsonb,revision=revision+1 WHERE public_id::text=${ref}`,
    );
  else
    await db.execute(
      sql`UPDATE organisations SET links=${JSON.stringify(links)}::jsonb,website=CASE WHEN ${!!row.website && canonicalCommunityUrl(row.website) === canonical} THEN NULL ELSE website END,profile_revision=profile_revision+1 WHERE slug=${ref}`,
    );
  await db.execute(
    sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},'community.link_blocked',${`${kind}:${ref}`},${note})`,
  );
  if (row.owner_id)
    await db.execute(
      sql`INSERT INTO notifications(user_id,title,href) VALUES(${row.owner_id},'A community link was disabled after moderation.',${kind === "profile_link" ? "/you" : "/workspace"})`,
    );
}
