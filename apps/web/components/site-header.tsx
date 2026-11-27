"use client";
import Link from "next/link";
import { useState } from "react";
import { usePlatform } from "./provider";
import { BrowsingLocation } from "./location-switcher";
import { Brand } from "./ui";
import { Icon } from "./icons";
import { SignOut } from "./sign-out";
export function SiteHeader({ browse = false }: { browse?: boolean }) {
  const [open, setOpen] = useState(false),
    { user } = usePlatform();
  return (
    <header className="site-bar">
      <div className="site-bar-inner marketing-wrap">
        <Brand />
        <nav aria-label="Primary" className={open ? "is-open" : ""}>
          {browse ? (
            <>
              <Link href="/explore" onClick={() => setOpen(false)}>
                Explore
              </Link>
              <Link href="/missions" onClick={() => setOpen(false)}>
                Volunteer
              </Link>
              <Link href="/organisations" onClick={() => setOpen(false)}>
                Organisations
              </Link>
              <a href="/#how" onClick={() => setOpen(false)}>
                How it works
              </a>
            </>
          ) : (
            <>
              <a href="/#how" onClick={() => setOpen(false)}>
                How it works
              </a>
              <Link href="/explore">Explore communities</Link>
              <a href="/#organisations">For organisations</a>
            </>
          )}
          {!user ? (
            <Link href="/login" className="menu-signin" onClick={() => setOpen(false)}>
              Sign in
            </Link>
          ) : null}
          {user ? <SignOut /> : null}
        </nav>
        <div className="end">
          <BrowsingLocation />
          <Link href={user ? "/city" : "/login"} className="header-signin">
            {user ? "My community" : "Sign in"}
          </Link>
          <Link className="btn" href={user ? "/report" : "/signup"}>
            {user ? "Report an issue" : "Get involved"}
          </Link>
          <button
            type="button"
            className="menu-btn"
            aria-label="Toggle menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Icon name={open ? "close" : "menu"} />
          </button>
        </div>
      </div>
    </header>
  );
}
