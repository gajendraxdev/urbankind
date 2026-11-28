"use client";
import { Icon } from "@/components/icons";
import { Avatar } from "@/components/avatar";
import { usePlatform } from "@/components/provider";
import { EmptyState, PageHeading } from "@/components/ui";
import { api } from "@/lib/api";

import type { Issue, Mission, Org } from "@/lib/types";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ReportActivity, MissionActivity, GiftActivity, type Gift } from "./activity-list";
import { DonationHistoryPreview } from "@/features/support/history";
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
        <Avatar name={user.name} src={user.profile.avatarUrl} />
        <div>
          <h2>{user.name}</h2>
          <p>
            {user.neighbourhood ? `${user.neighbourhood} · ` : ""}
            {cities.find((c) => c.slug === user.city)?.name ?? "Your community"} · {user.role}
          </p>
        </div>
      </div>
      <div className="actions membership-account-link">
        <Link className="btn-quiet" href="/you/memberships">
          Invitations &amp; requests
        </Link>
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
              <strong>{data.totals.contributions + (data.totals.donations ?? 0)}</strong>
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
      <DonationHistoryPreview />
      <div className="section-head">
        <h2>Account preferences</h2>
      </div>
      <div className="account-shortcuts">
        <Link href="/settings">
          <Icon name="settings" />
          <span>
            <strong>Edit profile</strong>
            <small>Personal details, interests and location</small>
          </span>
          <Icon name="chevron" />
        </Link>
        <Link href="/settings?section=Privacy">
          <Icon name="shield" />
          <span>
            <strong>Privacy</strong>
            <small>Manage profile visibility and sharing</small>
          </span>
          <Icon name="chevron" />
        </Link>
      </div>
    </>
  );
}
