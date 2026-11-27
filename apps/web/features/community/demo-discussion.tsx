import Link from "next/link";
import { api } from "@/lib/server-api";
import { when } from "@/lib/format";

export async function DemoDiscussion({
  kind,
  targetRef,
}: {
  kind: "issue" | "post";
  targetRef: string;
}) {
  const data = await api<{
    comments: { body: string; name: string; profile: string | null; createdAt: string | null }[];
  }>(`/demo/discussions/${kind}/${encodeURIComponent(targetRef)}`).catch(() => null);
  if (!data?.comments.length) return null;
  return (
    <section className="panel form-stack" id="discussion">
      <h2>Example comments</h2>
      <p className="fine">Fictional, read-only conversation. No real participation is claimed.</p>
      {data.comments.map((comment, index) => (
        <article key={index} className="form-stack">
          {comment.profile ? (
            <Link className="text-link" href={comment.profile}>
              {comment.name}
            </Link>
          ) : (
            <strong>{comment.name}</strong>
          )}
          <p className="comment-body">{comment.body}</p>
          <small className="muted">{when(comment.createdAt)}</small>
        </article>
      ))}
    </section>
  );
}
