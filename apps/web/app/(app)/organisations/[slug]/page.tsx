import { MissionHistory } from "@/features/organisations/mission-history";
import { IssueList } from "@/features/discovery/issue-list";
import { api } from "@/lib/server-api";
import type { Issue, Mission, Org } from "@/lib/types";
import Link from "next/link";
import { ExternalLinks } from "@/features/profiles/external-links";
import { JoinOrganisation } from "@/features/organisations/join-organisation";
import { SupportButton } from "@/features/support/support-button";
import { Photo } from "@/components/photo";

export default async function OrganisationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await api<{
    organisation: Org;
    issues: Issue[];
    missions: Mission[];
    limit: number;
    pagination: {
      issues: { total: number; nextCursor: string | null };
      missions: { total: number; nextCursor: string | null };
    };
  }>(`/organisations/${slug}`);
  const o = d.organisation;
  const authority =
    o.kind === "government"
      ? await api<{
          authority: {
            subtype: string;
            services: string;
            communities: string[];
            categories: string[];
          } | null;
        }>(`/organisations/${slug}/authority`)
      : null;
  return (
    <>
      <Link className="text-link" href="/organisations">
        Meet more organisations
      </Link>
      {o.cover ? (
        <Photo className="detail-photo" src={o.cover} alt={o.name} size="detail" loading="eager" />
      ) : null}
      <div className="page-heading" style={{ marginTop: 28 }}>
        <div>
          <p className="kicker">
            {o.kindLabel} · {o.neighbourhood}, {o.city}
          </p>
          <h1>{o.name}</h1>
          {o.logo ? (
            <Photo className="organisation-logo" src={o.logo} alt={`${o.name} logo`} size="thumb" />
          ) : null}
          <div className="pills">
            {o.verified ? (
              <span className="pill">Identity reviewed by UrbanKind</span>
            ) : (
              <span className="pill">Not yet verified</span>
            )}
            <span className="pill">{o.focus}</span>
          </div>
        </div>
        <div className="actions">
          <SupportButton kind="organisation" slug={slug} />
          <JoinOrganisation slug={slug} key={slug} />
        </div>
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
      {o.serviceAreas.length ||
      o.contactEmail ||
      o.contactPhone ||
      o.publicAddress ||
      o.languages.length ||
      o.foundingYear ? (
        <div className="panel organisation-details">
          <h2>Close to the community.</h2>
          <dl>
            {o.serviceAreas.length ? (
              <div>
                <dt>Service areas</dt>
                <dd>{o.serviceAreas.join(", ")}</dd>
              </div>
            ) : null}
            {o.languages.length ? (
              <div>
                <dt>Languages</dt>
                <dd>{o.languages.join(", ")}</dd>
              </div>
            ) : null}
            {o.foundingYear ? (
              <div>
                <dt>Founded</dt>
                <dd>{o.foundingYear}</dd>
              </div>
            ) : null}
            {o.contactEmail ? (
              <div>
                <dt>Contact email</dt>
                <dd>
                  <a href={`mailto:${o.contactEmail}`}>{o.contactEmail}</a>
                </dd>
              </div>
            ) : null}
            {o.contactPhone ? (
              <div>
                <dt>Contact phone</dt>
                <dd>
                  <a href={`tel:${o.contactPhone.replace(/[^+\d]/g, "")}`}>{o.contactPhone}</a>
                </dd>
              </div>
            ) : null}
            {o.publicAddress ? (
              <div>
                <dt>Office / contact address</dt>
                <dd>{o.publicAddress}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}
      {o.kind === "government" ? (
        <section className="panel form-stack">
          <p className="kicker">PUBLIC AUTHORITY PROFILE</p>
          <h2>
            {authority?.authority
              ? "Approved coordination scope"
              : "Authority identity awaits approval"}
          </h2>
          <p className="fine">
            UrbanKind coordination is not an official municipal complaint submission or proof of
            government endorsement. Service communities are approximate platform areas.
          </p>
          {authority?.authority ? (
            <>
              <p>{authority.authority.services}</p>
              <p className="fine">Communities: {authority.authority.communities.join(", ")}</p>
              <p className="fine">Services: {authority.authority.categories.join(", ")}</p>
            </>
          ) : null}
        </section>
      ) : null}
      {o.links.length ? (
        <div className="panel">
          <ExternalLinks target={{ kind: "organisation_link", ref: slug }} links={o.links} />
        </div>
      ) : null}
      <div className="section-head">
        <h2>Turning care into action.</h2>
      </div>
      {d.missions.length ? (
        <MissionHistory
          initial={{ missions: d.missions, ...d.pagination.missions }}
          slug={slug}
          limit={d.limit}
        />
      ) : (
        <p className="muted">No missions published yet.</p>
      )}
      <div className="section-head">
        <h2>Issues we’re working on.</h2>
      </div>
      {d.issues.length ? (
        <IssueList
          initial={{ issues: d.issues, limit: d.limit, ...d.pagination.issues }}
          path={`/organisations/${slug}/issues`}
        />
      ) : (
        <p className="muted">Adopted community issues will appear here.</p>
      )}
    </>
  );
}
