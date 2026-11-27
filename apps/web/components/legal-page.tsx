import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "./site-header";
import { Brand } from "./ui";
import { Icon } from "./icons";
import { LegalLinks } from "./legal-links";

export type LegalSection = { id: string; title: string; content: ReactNode };

export function LegalContact() {
  // Only this deliberately public email may be rendered. Never fall back to
  // SMTP credentials, administrator allowlists or other operational secrets.
  const candidate = process.env.LEGAL_CONTACT_EMAIL?.trim() ?? "";
  const email = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(candidate) ? candidate : "";
  return (
    <>
      <p>This service is operated under the name UrbanKind.</p>
      {email ? (
        <p>
          For privacy requests, content concerns or questions about these terms, email{" "}
          <a href={`mailto:${email}`}>{email}</a>. Include the relevant report or profile link and a
          description of your request. Do not send passwords or sign-in codes.
        </p>
      ) : (
        <p>
          Submit a private request through{" "}
          <Link href="/settings?section=Privacy">Settings, Privacy</Link> for account access, a data
          copy, deletion or a privacy concern. Platform administrators can respond there. A public
          contact email has not yet been published.
        </p>
      )}
    </>
  );
}

export function LegalPage({
  title,
  summary,
  kind,
  sections,
}: {
  title: string;
  summary: string;
  kind: "privacy" | "terms";
  sections: LegalSection[];
}) {
  return (
    <>
      <SiteHeader />
      <main className="legal-page marketing-wrap">
        <header className="legal-hero">
          <span className="feature-icon">
            <Icon name={kind === "privacy" ? "shield" : "check"} />
          </span>
          <p className="kicker">URBANKIND · COMMUNITY & TRUST</p>
          <h1>{title}</h1>
          <p className="lede">{summary}</p>
          <p className="fine">Last updated: 27 November 2026</p>
        </header>
        <div className="legal-layout">
          <aside className="legal-contents">
            <nav aria-label="On this page">
              <strong>On this page</strong>
              {sections.map((section) => (
                <a key={section.id} href={`#${section.id}`}>
                  {section.title}
                </a>
              ))}
            </nav>
          </aside>
          <article className="legal-content">
            {sections.map((section) => (
              <section id={section.id} key={section.id}>
                <h2>{section.title}</h2>
                {section.content}
              </section>
            ))}
          </article>
        </div>
        <footer className="legal-footer">
          <Brand />
          <LegalLinks />
          <Link className="text-link" href="/">
            Back to UrbanKind
          </Link>
        </footer>
      </main>
    </>
  );
}
