"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";
import { usePlatform } from "./provider";
import { BrowsingLocation } from "./location-switcher";
import { Brand } from "./ui";
import { MobileNavigation } from "./mobile-navigation";
import { mainNavigation as navigation, mobileTabs, navigationGroups } from "@/lib/iconography";
import { SignOut } from "./sign-out";
import { VisitorChrome } from "./visitor-chrome";
import { AccountMenu } from "./account-menu";
import { Avatar } from "./avatar";
export function AppChrome({
  children,
  signedIn,
}: {
  children: React.ReactNode;
  signedIn: boolean;
}) {
  const pathname = usePathname(),
    { user, loading } = usePlatform(),
    active = (href: string) => pathname === href || pathname.startsWith(href + "/");
  if (!(loading ? signedIn : !!user)) return <VisitorChrome>{children}</VisitorChrome>;
  return (
    <div className="app-shell product-surface">
      <aside className="rail">
        <Brand />
        <Link className="rail-report" href="/report">
          <Icon name="plus" />
          Report an issue
        </Link>
        <nav aria-label="Main navigation">
          {navigationGroups.map((group) => (
            <div className="rail-group" key={group.label}>
              <p className="rail-group-label">{group.label}</p>
              {group.items.map(([href, label, icon]) => (
                <Link
                  key={href}
                  href={href}
                  data-active={active(href)}
                  aria-current={active(href) ? "page" : undefined}
                >
                  <Icon name={icon} />
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="rail-bottom">
          {user?.organisations.length ? (
            <Link href="/workspace" data-active={active("/workspace")}>
              <Icon name="briefcase" />
              Organisation workspace
            </Link>
          ) : null}
          {user?.admin ? (
            <Link href="/admin">
              <Icon name="shield" />
              Administration
            </Link>
          ) : null}
          {user ? (
            <Link href="/settings">
              <Icon name="settings" />
              Settings
            </Link>
          ) : null}
          {!user && !loading ? (
            <div className="rail-invite">
              <span className="mini-leaf">✳</span>
              <strong>
                Small actions.
                <br />
                Shared progress.
              </strong>
              <p>Your city is better with you in it.</p>
              <Link href="/signup">Join your community</Link>
            </div>
          ) : null}
          <Link href="/you" className="rail-account">
            <Avatar name={user?.name ?? "Your account"} src={user?.profile.avatarUrl} />
            <span>
              <strong>{user?.name ?? "Your account"}</strong>
              <small>{user ? "Your activity" : "Loading account…"}</small>
            </span>
            <Icon name="chevron" />
          </Link>
          {user ? <SignOut className="rail-sign-out" /> : null}
        </div>
      </aside>
      <div className="app-body">
        <header className="app-top">
          <div className="app-top-inner">
            <div className="mobile-brand">
              <Brand />
            </div>
            <BrowsingLocation />
            <div className="top-actions">
              <MobileNavigation items={navigation} />
              {user ? (
                <Link href="/notifications" aria-label="Notifications" className="icon-button">
                  <Icon name="bell" />
                </Link>
              ) : null}
              {user ? (
                <AccountMenu />
              ) : (
                <span className="avatar account-loading" aria-label="Loading account" />
              )}
            </div>
          </div>
        </header>
        <main className="stage" id="main-content">
          {children}
        </main>
        <nav className="tabs" aria-label="Mobile navigation">
          {mobileTabs.map(([href, label, icon]) => (
            <Link
              key={href}
              href={href}
              data-active={active(href)}
              aria-current={active(href) ? "page" : undefined}
            >
              <span className={href === "/report" ? "tab-plus" : ""}>
                <Icon name={icon} />
              </span>
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
