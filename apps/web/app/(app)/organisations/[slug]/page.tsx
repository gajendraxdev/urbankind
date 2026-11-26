import { EmptyState, IssueCard, MissionCard } from "@/components/ui";
import { api } from "@/lib/server-api";
import type { Issue, Mission, Org } from "@/lib/types";
import Link from "next/link";

export default async function OrganisationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await api<{ organisation: Org; issues: Issue[]; missions: Mission[] }>(
    `/organisations/${slug}`,
  );
  const o = d.organisation;
  return (
    <>
      <Link className="text-link" href="/organisations">
        Meet more organisations
      </Link>
      {o.cover ? (
        <img
          className="detail-photo"
          src={o.cover}
          alt={o.demo ? "Illustrative organisation cover" : o.name}
        />
      ) : null}
      <div className="page-heading" style={{ marginTop: 28 }}>
        <div>
          <p className="kicker">
            {o.kindLabel} · {o.neighbourhood}, {o.city}
          </p>
          <h1>{o.name}</h1>
          <div className="pills">
            {o.demo ? (
              <span className="demo-label">Demo organisation</span>
            ) : o.verified ? (
              <span className="pill">Identity reviewed by UrbanKind</span>
            ) : (
              <span className="pill">Not yet verified</span>
            )}
            <span className="pill">{o.focus}</span>
          </div>
        </div>
        <Link href="/missions" className="btn">
          Find a way to help
        </Link>
      </div>
      <div className="panel">
        <h2>Our story.</h2>
        <p className="lede" style={{ marginTop: 16 }}>
          {o.about}
        </p>
        {o.website && /^https:\/\//.test(o.website) ? (
          <a className="text-link" href={o.website} target="_blank" rel="noopener noreferrer">
            Visit organisation website
          </a>
        ) : null}
      </div>
      <div className="section-head">
        <h2>Turning care into action.</h2>
      </div>
      {d.missions.length ? (
        <div className="grid-2">
          {d.missions.map((m) => (
            <MissionCard key={m.slug} mission={m} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="The next chapter is coming."
          description="Volunteer missions will appear here when the organisation publishes them."
        />
      )}
      <div className="section-head">
        <h2>Issues we’re working on.</h2>
      </div>
      {d.issues.length ? (
        d.issues.map((i) => <IssueCard key={i.slug} issue={i} />)
      ) : (
        <p className="muted">Adopted community issues will appear here.</p>
      )}
    </>
  );
}
