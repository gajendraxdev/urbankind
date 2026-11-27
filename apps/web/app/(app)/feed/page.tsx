import { FeedList } from "@/features/discovery/collections";
import { discoveryQuery } from "@/lib/discovery";
import { DiscoveryScope } from "@/components/discovery-scope";
import { IssueCard, MissionCard, PageHeading } from "@/components/ui";
import { DiscoveryEmpty } from "@/components/discovery-empty";
import { canManageOrganisation, isUpcomingMission } from "@/lib/discovery-content";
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
    api<{ posts: Post[]; total: number; nextCursor: number | null }>(`/feed${scope}`),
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
            <FeedList
              path={`/feed${scope}`}
              initial={{ items: feed.posts, total: feed.total, nextCursor: feed.nextCursor }}
            />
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
