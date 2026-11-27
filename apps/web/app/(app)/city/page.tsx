import { CityMap } from "@/components/map";

import { EmptyState, IssueCard, MissionCard, OrgCard, PageHeading } from "@/components/ui";

import { Icon } from "@/components/icons";

import { api, publicViewer } from "@/lib/server-api";

import type { HomePayload } from "@/lib/types";
import { GuestHome } from "@/features/discovery/guest-home";

import Link from "next/link";
import { ModuleLinks } from "@/components/civic-icons";

export default async function CityPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const signedIn = !!(await publicViewer());
  if (!signedIn) return <GuestHome scope={(await searchParams).scope} />;
  const home = await api<HomePayload>("/home");
  const places = [home.featured, ...home.issues].filter((i) => i != null);
  return (
    <>
      <PageHeading
        icon="home"
        eyebrow={`${home.city.toUpperCase()} · YOUR COMMUNITY`}
        title="A little care goes a long way."
        description="See what needs attention, find people who care, and be part of what changes next."
        action={
          <Link className="btn" href="/report">
            <Icon name="plus" />
            Report an issue
          </Link>
        }
      />

      {Object.values(home.stats).some((n) => n > 0) ? (
        <div className="stat-cards">
          {(
            [
              ["/explore", "Issues reported", home.stats.issues, "report"],
              ["/explore", "Verified resolutions", home.stats.resolved, "impact"],
              ["/missions", "Volunteer registrations", home.stats.volunteers, "volunteer"],
              ["/organisations", "Verified organisations", home.stats.organisations, "building"],
            ] as const
          ).map(([href, label, n, icon]) => (
            <Link key={String(label)} href={String(href)}>
              <span className="stat-top">
                {label}
                <Icon name={icon} />
              </span>
              <strong>{n}</strong>
              <small>Community activity</small>
            </Link>
          ))}
        </div>
      ) : null}

      <ModuleLinks />
      <div className="welcome-banner">
        <div className="welcome-copy">
          <p className="kicker">EVERY SMALL ACTION ADDS UP</p>
          <h2>
            Your city needs
            <br />
            your kind of care.
          </h2>
          <p>
            Find a mission, share what you’ve noticed, or discover an organisation making a
            difference near you.
          </p>
          <div className="actions">
            <Link className="btn" href="/missions">
              Find a volunteer mission
            </Link>
            <Link className="text-link" href="/organisations">
              Meet your community
            </Link>
          </div>
        </div>
        <img src="/media/cleanup.jpg" alt="Illustrative community clean-up" />
      </div>

      <div className="section-head">
        <div>
          <h2>Around your neighbourhood</h2>
          <p className="section-subtitle">Local reports that could use a little attention.</p>
        </div>
        <Link href="/explore">View city map</Link>
      </div>

      {places.length ? (
        <div className="split">
          <div>
            {places.slice(0, 4).map((i) => (
              <IssueCard key={i.slug} issue={i} />
            ))}
          </div>
          <CityMap issues={places} />
        </div>
      ) : (
        <>
          <CityMap issues={places} />
          <EmptyState
            title={`Be the first to share in ${home.city}.`}
            description="Your first report could be the start of a better street, a cleaner park, or a stronger community."
            href="/report"
            label="Share your first report"
            icon="pin"
          />
        </>
      )}

      <div className="section-head">
        <div>
          <h2>Make time for good.</h2>
          <p className="section-subtitle">A few hours can make someone’s neighbourhood better.</p>
        </div>
        <Link href="/missions">All missions</Link>
      </div>
      {home.missions.length ? (
        <div className="grid-2">
          {home.missions.slice(0, 2).map((m) => (
            <MissionCard key={m.slug} mission={m} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="A new mission is waiting to happen."
          description="Organisations can create a local initiative and invite neighbours to join."
          href="/workspace"
          label="Organise a mission"
          icon="flag"
        />
      )}

      <div className="section-head">
        <h2>People with a purpose.</h2>
        <Link href="/organisations">All organisations</Link>
      </div>
      {home.organisations.length ? (
        <div className="grid-3">
          {home.organisations.map((o) => (
            <OrgCard key={o.slug} org={o} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="Bring your organisation to the community."
          description="Give your work a public home and connect with people who want to help."
          href="/organisations/new"
          label="Register an organisation"
          icon="building"
        />
      )}
    </>
  );
}
