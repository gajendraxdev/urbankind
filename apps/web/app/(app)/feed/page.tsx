import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { IssueCard, MissionCard, PageHeading } from "@/components/ui";
import { DiscoveryEmpty } from "@/components/discovery-empty";
import { canManageOrganisation, isUpcomingMission } from "@/lib/discovery-content";
import { when } from "@/lib/format";
import { api, publicViewer } from "@/lib/server-api";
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
  demo?: boolean;
};

export default async function Community({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const scope = await discoveryQuery((await searchParams).scope);
  const [feed, issues, missions, user] = await Promise.all([
    api<{ posts: Post[] }>(`/feed${scope}`),
    api<{ issues: Issue[] }>(`/issues${scope}`),
    api<{ missions: Mission[] }>(`/missions${scope}`),
    publicViewer(),
  ]);
  const now = Date.now();
  const upcoming = missions.missions.filter((mission) => isUpcomingMission(mission, now));
  return (
    <>
      <DiscoveryScope />
      <PageHeading
        icon="community"
        eyebrow="YOUR CITY’S GOOD SIDE"
        title="Community updates."
        description="News and progress shared by organisations."
        action={
          feed.posts.length && canManageOrganisation(user) ? (
            <Link className="btn" href="/workspace">
              Share organisation news
            </Link>
          ) : undefined
        }
      />
      <div className={upcoming.length ? "split" : ""}>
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
                  {p.demo ? "View example comments" : "Join the discussion"}
                </Link>
              </article>
            ))
          ) : (
            <DiscoveryEmpty kind="updates" />
          )}
          {issues.issues.length ? (
            <>
              <div className="section-head">
                <h2>Community reports</h2>
              </div>
              {issues.issues.slice(0, 8).map((i) => (
                <IssueCard key={i.slug} issue={i} />
              ))}
            </>
          ) : null}
        </div>
        {upcoming.length ? (
          <aside>
            <div className="section-head">
              <h2>Upcoming volunteer missions</h2>
            </div>
            <div className="detail">
              {upcoming.slice(0, 2).map((m) => (
                <MissionCard key={m.slug} mission={m} />
              ))}
            </div>
          </aside>
        ) : null}
      </div>
    </>
  );
}
