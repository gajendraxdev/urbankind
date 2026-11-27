import Link from "next/link";
import { api } from "@/lib/server-api";
import { when } from "@/lib/format";
import { Discussion } from "@/features/community/discussion";
import { DemoDiscussion } from "@/features/community/demo-discussion";
import { PageHeading } from "@/components/ui";

export default async function OrganisationUpdate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { post } = await api<{
    post: {
      id: number;
      body: string;
      photo_url: string | null;
      created_at: string;
      org_name: string;
      org_slug: string;
      verified: boolean;
      demo?: boolean;
    };
  }>(`/posts/${id}`);
  return (
    <>
      <PageHeading
        icon="community"
        eyebrow="COMMUNITY UPDATE"
        title={post.org_name}
        description={when(post.created_at)}
      />
      <article className="panel">
        <Link className="text-link" href={`/organisations/${post.org_slug}`}>
          Meet the organisation ↗
        </Link>
        <p className="comment-body">{post.body}</p>
        {post.photo_url ? (
          <img
            className="detail-photo"
            src={`/media/${post.photo_url}`}
            alt="Organisation update"
          />
        ) : null}
      </article>
      {post.demo ? (
        <DemoDiscussion kind="post" targetRef={String(post.id)} />
      ) : (
        <Discussion kind="post" targetRef={String(post.id)} />
      )}
    </>
  );
}
