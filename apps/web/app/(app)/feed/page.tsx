import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { EmptyState, IssueCard, MissionCard, PageHeading } from "@/components/ui";
import { when } from "@/lib/format";
import { api } from "@/lib/server-api";
import type { Issue, Mission } from "@/lib/types";
import Link from "next/link";

type Post = {
  id: number;
  body: string;
  photo_url: string | null;
  created_at: string;
  org_slug: string;
  org_name: string;
  verified: boolean;
};

export default async function Community({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = await discoveryQuery((await searchParams).scope);
  const [feed, issues, missions] = await Promise.all([
    api<{ posts: Post[] }>(`/feed${scope}`),
    api<{ issues: Issue[] }>(`/issues${scope}`),
    api<{ missions: Mission[] }>(`/missions${scope}`),
  ]);
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        icon="community"
        eyebrow="YOUR CITY’S GOOD SIDE"
        title="A community worth showing up for."
        description="Stories, progress and opportunities from the people making your city a little better."
        action={
          <Link className="btn" href="/workspace">
            Share organisation news
          </Link>
        }
      />
      <div className="split">
        <div>
          {feed.posts.length ? (
            feed.posts.map((p) => (
              <article className="post" key={p.id}>
                <div className="post-head">
                  <span className="avatar">{p.org_name[0]}</span>
                  <div>
                    <Link href={`/organisations/${p.org_slug}`}>
                      <strong>{p.org_name}</strong>
                    </Link>
                    <small>
                      {when(p.created_at)} {p.verified ? " · Verified organisation" : ""}
                    </small>
                  </div>
                </div>
                <p style={{ whiteSpace: "pre-wrap" }}>{p.body}</p>
                {p.photo_url ? (
                  <img src={`/media/${p.photo_url}`} alt="Organisation update" />
                ) : null}
                <Link className="text-link" href={`/updates/${p.id}#discussion`}>
                  Join the discussion
                </Link>
              </article>
            ))
          ) : (
            <EmptyState
              icon="community"
              title="Start a conversation through action."
              description="Organisation updates will appear here. Share a mission, a milestone or a little community progress."
              href="/workspace"
              label="Share your organisation’s work"
            />
          )}
          <div className="section-head">
            <h2>What neighbours have noticed.</h2>
          </div>
          {issues.issues.slice(0, 8).map((i) => (
            <IssueCard key={i.slug} issue={i} />
          ))}
        </div>
        <aside>
          <div className="panel">
            <p className="kicker">A LITTLE LOCAL GOOD</p>
            <h2>There’s a place for everyone.</h2>
            <p className="section-subtitle">
              Report what needs attention. Support the people helping. Show up when you can.
            </p>
            <Link className="text-link" href="/report">
              Share a local issue
            </Link>
          </div>
          <div className="section-head">
            <h2>Coming together soon.</h2>
          </div>
          <div className="detail">
            {missions.missions.slice(0, 2).map((m) => (
              <MissionCard key={m.slug} mission={m} />
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}
