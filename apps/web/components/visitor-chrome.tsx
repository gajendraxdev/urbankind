"use client";

import { usePathname } from "next/navigation";
import { SiteHeader } from "./site-header";
import { DiscoveryWelcome } from "./discovery-welcome";
import { LegalLinks } from "./legal-links";

export function VisitorChrome({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const discovery = [
    "/city",
    "/explore",
    "/missions",
    "/organisations",
    "/feed",
    "/support",
  ].includes(path);
  return (
    <div className="visitor-shell">
      <SiteHeader browse />
      <main className="visitor-stage marketing-wrap" id="main-content">
        {discovery ? <DiscoveryWelcome /> : null}
        {children}
      </main>
      <footer className="visitor-footer marketing-wrap">
        <p>UrbanKind · Small actions. Shared progress.</p>
        <LegalLinks />
      </footer>
    </div>
  );
}
