"use client";
import Link from "next/link";
import { useState } from "react";
import { usePlatform } from "@/components/provider";
import { EmptyState, PageHeading } from "@/components/ui";
import { Icon } from "@/components/icons";
import { when } from "@/lib/format";
import { useNotifications } from "./notification-provider";

export function NotificationCenter() {
  const { user, loading: accountLoading } = usePlatform(),
    { notifications, unreadCount, loading, error, refresh, markRead, markAllRead } =
      useNotifications();
  const [saving, setSaving] = useState(false);
  if (accountLoading || loading)
    return <div className="skeleton" aria-label="Loading notifications" />;
  if (!user)
    return (
      <EmptyState
        icon="bell"
        title="Your notifications"
        description="Sign in to see your updates."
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
          unreadCount > 0 ? (
            <button
              className="btn-quiet"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await markAllRead();
                } catch {
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? "Saving…" : "Mark all as read"}
            </button>
          ) : undefined
        }
      />
      <div className="notification-preferences-link">
        <Link className="text-link" href="/settings?section=Notifications">
          Manage notification preferences <Icon name="chevron" />
        </Link>
      </div>
      {error ? (
        <div className="banner bad" role="alert">
          {error}{" "}
          <button className="text-link" onClick={() => void refresh()}>
            Retry
          </button>
        </div>
      ) : null}
      {notifications.length ? (
        notifications.map((n) => (
          <Link
            className="card notification-card"
            data-unread={!n.read}
            href={n.href}
            key={n.id}
            onClick={() => {
              if (!n.read) void markRead(n.id).catch(() => {});
            }}
          >
            <span className="feature-icon">
              <Icon
                name={
                  n.kind.startsWith("resolution")
                    ? "check"
                    : n.kind.startsWith("report")
                      ? "report"
                      : "bell"
                }
              />
            </span>
            <div>
              <h3>{n.title}</h3>
              <p className="fine">
                {when(n.created_at)} · {n.read ? "Read" : "Unread"}
              </p>
            </div>
          </Link>
        ))
      ) : !error ? (
        <EmptyState
          icon="bell"
          title="All quiet for now."
          description="Updates will appear here when there is activity on your reports or organisation."
        />
      ) : null}
    </>
  );
}
