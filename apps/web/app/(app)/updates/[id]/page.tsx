import Link from "next/link";
import { api } from "@/lib/server-api";
import { when } from "@/lib/format";
import { Discussion } from "@/features/community/discussion";
import { PageHeading } from "@/components/ui";
import { Photo } from "@/components/photo";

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
        title={post.org_name}
        description={when(post.created_at)}
        descriptionMode="inline"
      />
      <article className="panel">
        <Link className="text-link" href={`/organisations/${post.org_slug}`}>
          Meet the organisation ↗
        </Link>
        <p className="comment-body">{post.body}</p>
        {post.photo_url ? (
          <Photo
            className="detail-photo"
            src={post.photo_url.startsWith("/") ? post.photo_url : `/media/${post.photo_url}`}
            alt="Organisation update"
            size="detail"
          />
        ) : null}
      </article>
      <Discussion kind="post" targetRef={String(post.id)} />
    </>
  );
}
