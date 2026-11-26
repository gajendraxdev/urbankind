"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";
import { usePlatform } from "./provider";
import { BrowsingLocation } from "./location-switcher";
import { Brand } from "./ui";
import { MobileNavigation } from "./mobile-navigation";
const navigation = [
  ["/city", "Overview", "home"],
  ["/explore", "Explore places", "map"],
  ["/report", "Report an issue", "plus"],
  ["/feed", "Community", "community"],
  ["/missions", "Volunteer missions", "flag"],
  ["/organisations", "Organisations", "building"],
  ["/support", "Support a cause", "heart"],
  ["/intelligence", "City insights", "chart"],
] as const;
export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname(),
    { user, location } = usePlatform(),
    active = (href: string) => pathname === href || pathname.startsWith(href + "/");
  return (
    <div className="app-shell">
      <aside className="rail">
        <Brand />
        <div className="rail-label">YOUR NEIGHBOURHOOD, CONNECTED</div>
        <nav aria-label="Main navigation">
          {navigation.map(([href, label, icon]) => (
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
          {!user ? (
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
            <span className="avatar">{user?.name?.[0]?.toUpperCase() ?? "U"}</span>
            <span>
              <strong>{user?.name ?? "Hello, neighbour"}</strong>
              <small>{user ? "Your impact & activity" : "Join your community"}</small>
            </span>
            <Icon name="chevron" />
          </Link>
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
                <Link href="/you" className="avatar" aria-label="Your profile">
                  {user.name[0]?.toUpperCase()}
                </Link>
              ) : (
                <Link className="btn btn-small" href="/signup">
                  <span>
                    Join<span className="join-long"> UrbanKind</span>
                  </span>
                </Link>
              )}
            </div>
          </div>
        </header>
        <main className="stage" id="main-content">
          {!location &&
          ["/city", "/explore", "/missions", "/organisations", "/support", "/feed"].includes(
            pathname,
          ) ? (
            <div className="location-welcome">
              <span className="feature-icon">
                <Icon name="pin" />
              </span>
              <div>
                <strong>A little closer to what matters.</strong>
                <p>Choose a starting point to discover your community, or explore everywhere.</p>
              </div>
              <BrowsingLocation />
            </div>
          ) : null}
          {children}
        </main>
        <nav className="tabs" aria-label="Mobile navigation">
          {[
            ["/city", "Home", "home"],
            ["/explore", "Explore", "map"],
            ["/report", "Report", "plus"],
            ["/feed", "Community", "community"],
            ["/you", "You", "user"],
          ].map(([href, label, icon]) => (
            <Link key={href} href={href} data-active={active(href)}>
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
