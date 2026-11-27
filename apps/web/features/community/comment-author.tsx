import Link from "next/link";
import { when } from "@/lib/format";

export function CommentAuthor({
  name,
  profile,
  createdAt,
  edited = false,
  pinned = false,
}: {
  name: string;
  profile?: string | null;
  createdAt: string | null;
  edited?: boolean;
  pinned?: boolean;
}) {
  return (
    <div className="comment-meta">
      <span className="avatar" aria-hidden="true">
        {name[0]?.toUpperCase() ?? "·"}
      </span>
      <div>
        <strong>{profile ? <Link href={profile}>{name}</Link> : name}</strong>
        <small>
          <time dateTime={createdAt ?? undefined}>{when(createdAt)}</time>
          {edited ? " · Edited" : ""}
          {pinned ? " · Pinned announcement" : ""}
        </small>
      </div>
    </div>
  );
}
