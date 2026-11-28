"use client";
import Link from "next/link";
import { Photo } from "@/components/photo";
import { OrgCard, MissionCard } from "@/components/ui";
import { ResourceCard, type ResourceRequest } from "@/features/community/resources";
import { when, rupee } from "@/lib/format";
import { PagedList, type CollectionPage } from "./paged-list";
import type { Org, Mission } from "@/lib/types";
export type FeedPost = {
  id: number;
  body: string;
  photo_url: string | null;
  created_at: string;
  org_slug: string;
  org_name: string;
  verified: boolean;
  demo?: boolean;
};
export type CampaignSummary = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  target: number;
  raised: number;
  org: { slug: string; name: string };
};
export function OrganisationList({
  initial,
  path,
}: {
  initial: CollectionPage<Org>;
  path: string;
}) {
  return (
    <PagedList
      initial={initial}
      path={path}
      field="organisations"
      keyOf={(o) => o.slug}
      className="grid-3"
      render={(o) => <OrgCard org={o} />}
    />
  );
}
export function MissionList({
  initial,
  path,
  upcoming = false,
}: {
  initial: CollectionPage<Mission>;
  path: string;
  upcoming?: boolean;
}) {
  return (
    <PagedList
      initial={initial}
      path={path}
      field="missions"
      keyOf={(m) => m.slug}
      render={(m) => <MissionCard mission={m} />}
      className={upcoming ? undefined : "grid-2"}
      renderAll={
        upcoming
          ? (items) => (
              <div className="grid-2">
                {[...items]
                  .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!))
                  .map((m) => (
                    <MissionCard key={m.slug} mission={m} />
                  ))}
              </div>
            )
          : undefined
      }
    />
  );
}
export function ResourceList({
  initial,
  path,
}: {
  initial: CollectionPage<ResourceRequest>;
  path: string;
}) {
  return (
    <PagedList
      initial={initial}
      path={path}
      field="requests"
      keyOf={(r) => r.id}
      className="grid-2"
      render={(r) => <ResourceCard request={r} />}
    />
  );
}
export function FeedList({ initial, path }: { initial: CollectionPage<FeedPost>; path: string }) {
  return (
    <PagedList
      initial={initial}
      path={path}
      field="posts"
      keyOf={(p) => p.id}
      render={(p) => (
        <article className="post">
          <div className="post-head">
            <span className="avatar">{p.org_name[0]}</span>
            <div>
              <Link href={`/organisations/${p.org_slug}`}>
                <strong>{p.org_name}</strong>
              </Link>
              <small>
                {when(p.created_at)}
                {p.verified ? " · Verified organisation" : ""}
              </small>
            </div>
          </div>
          <p className="comment-body">{p.body}</p>
          {p.photo_url ? (
            <Photo
              src={p.photo_url.startsWith("/") ? p.photo_url : `/media/${p.photo_url}`}
              alt="Organisation update"
              size="detail"
            />
          ) : null}
          <Link className="text-link" href={`/updates/${p.id}#discussion`}>
            Join the discussion
          </Link>
        </article>
      )}
    />
  );
}
export function CampaignList({
  initial,
  path,
}: {
  initial: CollectionPage<CampaignSummary>;
  path: string;
}) {
  return (
    <PagedList
      initial={initial}
      path={path}
      field="campaigns"
      keyOf={(c) => c.slug}
      className="grid-2"
      render={(c) => (
        <article className="panel form-stack">
          <span className="pill">Simulated campaign</span>
          <h2>{c.title}</h2>
          <p>{c.summary}</p>
          <strong>
            {rupee(c.raised)} of {rupee(c.target)}
          </strong>
          <Link className="text-link" href={`/give/${c.slug}`}>
            See campaign & budget
          </Link>
        </article>
      )}
    />
  );
}
