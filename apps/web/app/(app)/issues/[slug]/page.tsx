import { AuthorityHandling } from "@/features/community/authority-handling";
import { Discussion } from "@/features/community/discussion";
import { DemoDiscussion } from "@/features/community/demo-discussion";
import { Compare } from "@/components/compare";
import { IssueCard } from "@/components/ui";
import { IssueWorkflow } from "@/features/issues/workflow";
import { when } from "@/lib/format";
import { api } from "@/lib/server-api";
import type { Issue, Mission } from "@/lib/types";
import Link from "next/link";
import { CategoryIcon } from "@/components/civic-icons";
import { ReportReview } from "@/components/report-review";
import { PlaceMap } from "@/components/place-map";
import { EvidencePhoto } from "@/components/evidence-photo";

export default async function IssuePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await api<{
    issue: Issue;
    viewer: { owns: boolean; confirmed: boolean; canVerify: boolean };
    events: { label: string; detail: string | null; at: string | null }[];
    missions: Mission[];
    nearby: Issue[];
  }>(`/issues/${slug}`);
  const i = data.issue;
  return (
    <>
      <div className="detail-header">
        <Link className="text-link" href="/explore">
          All community reports
        </Link>
        <p className="kicker category-label">
          <CategoryIcon category={i.category} />
          {i.categoryLabel} · {i.neighbourhood}
        </p>
        <h1>{i.title}</h1>
        {i.publicationStatus === "published" ? (
          <Link className="btn report-action-link" href="#take-action">
            Take action
          </Link>
        ) : null}
        <div className="pills">
          <span className="pill" data-status={i.status}>
            {i.publicationStatus === "published" ? i.statusLabel : "Private submission"}
          </span>
          <span className="pill" data-severity={i.severity}>
            {i.severity} priority
          </span>
          {i.demo ? <span className="demo-label">Demo report · Illustrative evidence</span> : null}
          <span className="fine">
            {i.publicationStatus === "published"
              ? `${i.confirms} community confirmations`
              : "Visible only to the reporter and admins"}
          </span>
        </div>
        <p className="lede">{i.summary}</p>
        <nav className="detail-subnav" aria-label="Report sections">
          <a href="#report-evidence">Photo</a>
          <a href="#report-location">Location</a>
          <a href="#report-history">Progress</a>
          {i.publicationStatus === "published" ? <a href="#discussion">Comments</a> : null}
        </nav>
      </div>
      {i.publicationStatus !== "published" ? (
        <div className="review-lead">
          <ReportReview issue={i} />
        </div>
      ) : null}
      <div className="detail-columns">
        <div className="detail">
          <div id="report-evidence">
            {i.photo ? <EvidencePhoto src={i.photo} alt={`Report evidence: ${i.title}`} /> : null}
          </div>
          <p className="fine">
            {i.demo
              ? "Sample scene, not original evidence from this location."
              : `${i.publicationStatus === "published" ? "Shared" : "Submitted"} by ${i.reporter} · ${when(i.createdAt)}`}
          </p>
          {i.riskNote ? <p className="note">{i.riskNote}</p> : null}
          <div id="report-location">
            <PlaceMap
              illustrative={i.demo}
              lat={i.lat}
              lng={i.lng}
              address={`${i.address}, ${i.neighbourhood}`}
              title="Report location"
            />
          </div>
          {i.afterPhoto && i.photo ? (
            <section className="panel">
              <h2>The difference, side by side.</h2>
              <p className="section-subtitle">
                {i.demo ? "Illustrative demo comparison." : i.completionNote}
              </p>
              <Compare before={i.photo} after={i.afterPhoto} label={i.title} />
            </section>
          ) : null}
          <section className="panel" id="report-history">
            <h2>Progress</h2>
            <ol className="timeline">
              {data.events.map((e, n) => (
                <li key={`${e.at}-${n}`}>
                  <strong>{e.label}</strong>
                  <small>{when(e.at)}</small>
                  <p>{e.detail}</p>
                </li>
              ))}
            </ol>
          </section>
          {i.org ? (
            <div className="panel">
              <p className="kicker">COMMUNITY PARTNER</p>
              <h2>{i.org.name}</h2>
              <Link className="text-link" href={`/organisations/${i.org.slug}`}>
                Meet the organisation
              </Link>
              {data.missions.map((m) => (
                <p key={m.slug}>
                  <Link className="text-link" href={`/missions/${m.slug}`}>
                    {m.title}
                  </Link>
                </p>
              ))}
            </div>
          ) : null}
          {i.publicationStatus === "published" && !i.demo ? (
            <AuthorityHandling slug={i.slug} beforePhoto={i.photo} />
          ) : null}
          {i.publicationStatus === "published" && (!i.demo || i.demoInteractive) ? (
            <Discussion kind="issue" targetRef={i.slug} />
          ) : null}
          {i.demo && !i.demoInteractive ? <DemoDiscussion kind="issue" targetRef={i.slug} /> : null}
        </div>
        <IssueWorkflow
          issue={i}
          owns={data.viewer.owns}
          confirmed={data.viewer.confirmed}
          canVerify={data.viewer.canVerify}
          missions={data.missions}
        />
      </div>
      {data.nearby.length ? (
        <>
          <div className="section-head">
            <h2>Nearby, and worth a look.</h2>
          </div>
          {data.nearby.map((n) => (
            <IssueCard key={n.slug} issue={n} />
          ))}
        </>
      ) : null}
    </>
  );
}
