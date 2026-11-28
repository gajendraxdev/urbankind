"use client";
import Link from "next/link";
import { usePlatform } from "./provider";
import { BrowsingLocation } from "./location-switcher";
import { Brand } from "./ui";
import { AccountMenu } from "./account-menu";
import { MobileNavigation } from "./mobile-navigation";
import { mainNavigation } from "@/lib/iconography";
const landingNavigation = [
  ["/city", "Community", "home"],
  ["/report", "Report an issue", "report"],
  ["/#how", "How it works", "spark"],
  ["/explore", "Explore communities", "explore"],
  ["/#organisations", "For organisations", "building"],
] as const;
export function SiteHeader({ browse = false }: { browse?: boolean }) {
  const { user } = usePlatform();
  return (
    <header className="site-bar">
      <div className="site-bar-inner marketing-wrap">
        <Brand />
        <nav aria-label="Primary">
          {browse ? (
            <>
              <Link href="/explore">Issues</Link>
              <Link href="/missions">Volunteer</Link>
              <Link href="/organisations">Organisations</Link>
              <Link href="/feed">Community</Link>
            </>
          ) : (
            <>
              <a href="/#how">How it works</a>
              <Link href="/explore">Explore communities</Link>
              <a href="/#organisations">For organisations</a>
            </>
          )}
          {!user ? (
            <Link href="/login" className="menu-signin">
              Sign in
            </Link>
          ) : null}
        </nav>
        <div className="end site-header-actions">
          <BrowsingLocation />
          <Link href={user ? "/city" : "/login"} className="header-signin">
            {user ? "My community" : "Sign in"}
          </Link>
          <Link className="btn" href={user ? "/report" : "/signup"}>
            {user ? "Report an issue" : "Get involved"}
          </Link>
          {user ? <AccountMenu /> : null}
          {browse ? (
            <MobileNavigation
              items={mainNavigation}
              className="public-navigation-trigger"
              label="Browse all sections"
              triggerLabel="More"
            />
          ) : (
            <MobileNavigation items={landingNavigation} className="site-navigation-trigger" />
          )}
        </div>
      </div>
    </header>
  );
}
