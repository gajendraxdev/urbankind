"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { usePlatform } from "./provider";
import { Icon } from "./icons";
import { SignOut } from "./sign-out";
import { Avatar } from "./avatar";

export function AccountMenu() {
  const { user } = usePlatform();
  const details = useRef<HTMLDetailsElement>(null);
  const path = usePathname();
  useEffect(() => {
    if (details.current) details.current.open = false;
  }, [path]);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (details.current && !details.current.contains(event.target as Node))
        details.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  if (!user) return null;
  return (
    <details
      ref={details}
      className="account-menu"
      onKeyDown={(event) => {
        if (event.key === "Escape" && details.current?.open) {
          details.current.open = false;
          details.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary aria-label="Account menu" className="account-menu-trigger">
        <Avatar name={user.name} src={user.profile.avatarUrl} />
        <Icon name="chevron-down" />
      </summary>
      <div
        className="account-menu-dropdown"
        onClick={(event) => {
          if ((event.target as Element).closest("a") && details.current)
            details.current.open = false;
        }}
      >
        <div className="account-menu-heading">
          <strong>{user.name}</strong>
          <small>Your UrbanKind account</small>
        </div>
        <Link href="/you">
          <Icon name="user" />
          Your activity
        </Link>
        <Link href="/settings">
          <Icon name="settings" />
          Profile & settings
        </Link>
        {user.organisations.length ? (
          <Link href="/workspace">
            <Icon name="briefcase" />
            Organisation workspace
          </Link>
        ) : null}
        {user.admin ? (
          <Link href="/admin">
            <Icon name="shield" />
            Administration
          </Link>
        ) : null}
        <SignOut />
      </div>
    </details>
  );
}
