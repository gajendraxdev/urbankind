import Link from "next/link";
import { when } from "@/lib/format";
import { Avatar } from "@/components/avatar";

export function CommentAuthor({
  name,
  avatarUrl,
  profile,
  createdAt,
  edited = false,
  pinned = false,
}: {
  name: string;
  avatarUrl?: string | null;
  profile?: string | null;
  createdAt: string | null;
  edited?: boolean;
  pinned?: boolean;
}) {
  return (
    <div className="comment-meta">
      <Avatar name={name} src={avatarUrl} />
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
