"use client";

import { SiteHeader } from "./site-header";
import { SocialLinks } from "./social-links";

export function VisitorChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="visitor-shell product-surface">
      <SiteHeader browse />
      <main className="visitor-stage marketing-wrap" id="main-content">
        {children}
      </main>
      <footer className="visitor-footer marketing-wrap">
        <p>UrbanKind · Small actions. Shared progress.</p>
        <SocialLinks />
      </footer>
    </div>
  );
}
