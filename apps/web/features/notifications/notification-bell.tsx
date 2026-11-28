"use client";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { useNotifications } from "./notification-provider";
export function NotificationBell() {
  const { unreadCount } = useNotifications();
  return (
    <Link
      href="/notifications"
      className="icon-button notification-bell"
      aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
    >
      <Icon name="bell" />
      {unreadCount > 0 ? (
        <span className="notification-count" aria-hidden="true">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      ) : null}
    </Link>
  );
}
