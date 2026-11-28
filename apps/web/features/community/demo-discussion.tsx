import { api } from "@/lib/server-api";
import { CommentAuthor } from "./comment-author";

export async function DemoDiscussion({
  kind,
  targetRef,
}: {
  kind: "issue" | "post";
  targetRef: string;
}) {
  const data = await api<{
    comments: {
      body: string;
      name: string;
      avatarUrl: string | null;
      profile: string | null;
      createdAt: string | null;
    }[];
  }>(`/demo/discussions/${kind}/${encodeURIComponent(targetRef)}`).catch(() => null);
  if (!data?.comments.length) return null;
  return (
    <section className="panel discussion" id="discussion" aria-labelledby="sample-comments-title">
      <div className="section-head">
        <h2 id="sample-comments-title">Comments</h2>
        <span className="muted">{data.comments.length}</span>
      </div>
      {data.comments.map((comment, index) => (
        <article key={index} className="discussion-comment">
          <CommentAuthor
            name={comment.name}
            avatarUrl={comment.avatarUrl}
            profile={comment.profile}
            createdAt={comment.createdAt}
          />
          <p className="comment-body">{comment.body}</p>
        </article>
      ))}
    </section>
  );
}
