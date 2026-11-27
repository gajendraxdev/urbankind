"use client";
import { Icon } from "@/components/icons";
import { usePlatform } from "@/components/provider";
import { EmptyState, PageHeading } from "@/components/ui";
import { api } from "@/lib/api";
import { when } from "@/lib/format";
import type { Issue, Mission, Org } from "@/lib/types";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ReportActivity, MissionActivity, GiftActivity, type Gift } from "./activity-list";
type Activity = {
  reports: Issue[];
  missions: Mission[];
  contributions: Gift[];
  organisations: Org[];
  totals: Record<string, number>;
  cursors: Record<string, number | null>;
  resolved: number;
};
export function Account() {
  const { user, cities, loading } = usePlatform(),
    [data, setData] = useState<Activity | null>(null),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0);
  useEffect(() => {
    if (user) {
      setError("");
      api<Activity>("/activity")
        .then(setData)
        .catch((e) => setError(e.message));
    }
  }, [user?.id, version]);
  if (loading) return <div className="skeleton" />;
  if (!user)
    return (
      <EmptyState
        icon="user"
        title="Your little corner of the city."
        description="Create an account to keep track of your reports, volunteer missions and the changes you help make."
        href="/signup"
        label="Join UrbanKind"
      />
    );
  return (
    <>
      <PageHeading
        icon="user"
        title="Your activity"
        description="Track your reports, volunteer registrations and contributions."
        action={
          <Link className="btn-quiet" href="/settings">
            Edit profile
          </Link>
        }
      />
      <div className="profile-hero">
        {user.profile.avatarUrl ? (
          <img className="avatar" src={user.profile.avatarUrl} alt="Your profile photo" />
        ) : (
          <span className="avatar">{user.name[0]?.toUpperCase()}</span>
        )}
        <div>
          <h2>{user.name}</h2>
          <p>
            {user.neighbourhood ? `${user.neighbourhood} · ` : ""}
            {cities.find((c) => c.slug === user.city)?.name ?? "Your community"} · {user.role}
          </p>
        </div>
      </div>
      {error ? (
        <div className="banner bad" role="alert">
          <p>{error}</p>
          <button type="button" className="text-link" onClick={() => setVersion((v) => v + 1)}>
            Retry loading activity
          </button>
        </div>
      ) : null}
      {data ? (
        <>
          <div className="stat-cards">
            <div>
              <span className="stat-top">
                Reports shared
                <Icon name="pin" />
              </span>
              <strong>{data.totals.reports}</strong>
            </div>
            <div>
              <span className="stat-top">
                Missions joined
                <Icon name="flag" />
              </span>
              <strong>{data.totals.missions}</strong>
            </div>
            <div>
              <span className="stat-top">
                Issues resolved
                <Icon name="check" />
              </span>
              <strong>{data.resolved}</strong>
            </div>
            <div>
              <span className="stat-top">
                Causes supported
                <Icon name="heart" />
              </span>
              <strong>{data.totals.contributions}</strong>
              <small>Simulated contributions</small>
            </div>
          </div>
          <div className="section-head">
            <h2>Your reports</h2>
            <Link href="/report">Share something new</Link>
          </div>
          {data.reports.length ? (
            <ReportActivity
              initial={{
                items: data.reports,
                total: data.totals.reports,
                nextCursor: data.cursors.reports,
              }}
            />
          ) : (
            <EmptyState
              title="Your first small move."
              description="Notice something that needs attention? Share a report with your community."
              href="/report"
              label="Report an issue"
            />
          )}
          <div className="section-head">
            <h2>Your missions</h2>
            <Link href="/missions">Find more opportunities</Link>
          </div>
          {data.missions.length ? (
            <MissionActivity
              initial={{
                items: data.missions,
                total: data.totals.missions,
                nextCursor: data.cursors.missions,
              }}
            />
          ) : (
            <p className="muted">The next good thing could be a few hours of your time.</p>
          )}
          {data.contributions.length ? (
            <div className="panel" style={{ marginTop: 25 }}>
              <h2>Causes you supported</h2>
              <GiftActivity
                initial={{
                  items: data.contributions,
                  total: data.totals.contributions,
                  nextCursor: data.cursors.contributions,
                }}
              />
            </div>
          ) : null}
        </>
      ) : !error ? (
        <div className="skeleton" />
      ) : null}
      <div className="section-head">
        <h2>Account preferences</h2>
      </div>
      <div className="account-shortcuts">
        <Link href="/settings">
          <Icon name="settings" />
          <span>
            <strong>Profile & settings</strong>
            <small>Personal details, interests and location</small>
          </span>
          <Icon name="chevron" />
        </Link>
        <Link href="/settings?section=Public+profile">
          <Icon name="shield" />
          <span>
            <strong>Public profile & privacy</strong>
            <small>Choose what you share with the community</small>
          </span>
          <Icon name="chevron" />
        </Link>
      </div>
    </>
  );
}
export function Notifications() {
  const { user, loading } = usePlatform(),
    [items, setItems] = useState<
      { id: number; title: string; href: string; read: boolean; created_at: string }[]
    >([]),
    [error, setError] = useState("");
  useEffect(() => {
    if (user)
      api<{ notifications: typeof items }>("/notifications")
        .then((v) => setItems(v.notifications))
        .catch((e) => setError(e.message));
  }, [user?.id]);
  if (loading) return <div className="skeleton" />;
  if (!user)
    return (
      <EmptyState
        icon="bell"
        title="Stay close to the change."
        description="Sign in to see updates from your reports, missions and organisation."
        href="/login?next=%2Fnotifications"
        label="Sign in"
      />
    );
  return (
    <>
      <PageHeading
        icon="bell"
        title="Notifications"
        description="Updates on your reports, missions and organisation."
        action={
          items.some((i) => !i.read) ? (
            <button
              className="btn-quiet"
              onClick={async () => {
                try {
                  await api("/notifications/read", { method: "POST" });
                  setItems(items.map((i) => ({ ...i, read: true })));
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Please try again.");
                }
              }}
            >
              Mark all as read
            </button>
          ) : undefined
        }
      />
      <div className="notification-preferences-link">
        <Link className="text-link" href="/settings?section=Notifications">
          Manage notification preferences <Icon name="chevron" />
        </Link>
      </div>
      {error ? <p className="banner bad">{error}</p> : null}
      {items.length ? (
        items.map((n) => (
          <Link className="card" href={n.href} key={n.id}>
            <span className="feature-icon">
              <Icon name="bell" />
            </span>
            <span>
              <h3>{n.title}</h3>
              <p className="fine">
                {when(n.created_at)} · {n.read ? "Read" : "New update"}
              </p>
            </span>
          </Link>
        ))
      ) : (
        <EmptyState
          icon="bell"
          title="All quiet for now."
          description="When there’s progress on your reports or organisation, you’ll hear about it here."
        />
      )}
    </>
  );
}
