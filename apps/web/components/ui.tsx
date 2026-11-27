import { when } from "@/lib/format";
import type { Issue, Mission, Org } from "@/lib/types";
import Link from "next/link";
import { Icon, type IconName } from "./icons";
import { CategoryIcon, ModuleIcon } from "./civic-icons";
import { civicModules, type CivicModule } from "@/lib/iconography";
import { missionAvailability } from "@/lib/discovery-content";

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="UrbanKind home">
      <img src="/urbankind-icon.svg" alt="" width={38} height={38} />
      <strong>UrbanKind</strong>
    </Link>
  );
}

export function Pill({ status, children }: { status?: string; children: React.ReactNode }) {
  return (
    <span className="pill" data-status={status}>
      {children}
    </span>
  );
}

export function IssueCard({ issue }: { issue: Issue }) {
  return (
    <Link className="card" href={`/issues/${issue.slug}`}>
      {issue.photo ? <img src={issue.photo} alt="" /> : <span />}
      <span>
        <p className="meta">
          <CategoryIcon category={issue.category} />
          {issue.categoryLabel} · {issue.neighbourhood}
          {issue.meters != null ? ` · ${issue.meters} m` : ""}
        </p>
        <h3>{issue.title}</h3>
        <span className="pills">
          {issue.demo ? <span className="demo-label">Demo report</span> : null}
          <Pill status={issue.status}>
            {issue.publicationStatus === "published"
              ? issue.statusLabel
              : issue.publicationStatus === "pending"
                ? "Checking report"
                : issue.publicationStatus === "rejected"
                  ? "Not accepted"
                  : "Awaiting review"}
          </Pill>
          <span className="pill" data-severity={issue.severity}>
            {issue.severity[0]?.toUpperCase()}
            {issue.severity.slice(1)}
          </span>
        </span>
      </span>
    </Link>
  );
}

export function MissionCard({ mission }: { mission: Mission }) {
  const availability = missionAvailability(mission);
  return (
    <Link className="tile" href={`/missions/${mission.slug}`}>
      {mission.photo ? <img src={mission.photo} alt="" /> : null}
      <span className="pad">
        <p className="kicker">
          {mission.neighbourhood}
          {mission.demo ? " · Demo mission" : ""}
        </p>
        <h3>{mission.title}</h3>
        <p className="muted">{mission.org.name}</p>
        <div className="tile-meta">
          <Icon name="volunteer" />
          {when(mission.startsAt)}
        </div>
        {availability.open ? (
          <div className="meter">
            <span
              style={{ width: `${Math.min(100, (mission.volunteers / mission.goal) * 100)}%` }}
            />
          </div>
        ) : null}
        <div className="progress-row">
          <span>{mission.volunteers} volunteers joined</span>
          <strong>{availability.label}</strong>
        </div>
      </span>
    </Link>
  );
}

export function OrgCard({ org }: { org: Org }) {
  return (
    <Link className="tile" href={`/organisations/${org.slug}`}>
      {org.cover ? <img src={org.cover} alt="" /> : null}
      <span className="pad">
        <p className="kicker">
          {org.kindLabel}
          {org.verified ? " · Verified organisation" : ""}
          {org.demo ? " · Demo profile" : ""}
        </p>
        <h3>{org.name}</h3>
        <p className="muted">{org.summary}</p>
      </span>
    </Link>
  );
}

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
  module,
  icon,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  module?: CivicModule;
  icon?: IconName;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="heading-context">
          {module ? (
            <ModuleIcon module={module} />
          ) : icon ? (
            <span className="feature-icon">
              <Icon name={icon} />
            </span>
          ) : null}
          <p className="kicker">
            {module ? <span className="module-name">{civicModules[module].name}</span> : null}
            {eyebrow}
          </p>
        </div>
        <h1>{title}</h1>
        {description ? <p className="lede">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
export function EmptyState({
  title,
  description,
  href,
  label,
  icon = "spark",
}: {
  title: string;
  description: string;
  href?: string;
  label?: string;
  icon?: IconName;
}) {
  return (
    <div className="empty-state">
      <Icon name={icon} />
      <h2>{title}</h2>
      <p>{description}</p>
      {href ? (
        <Link className="btn" href={href}>
          {label ?? "Get started"}
        </Link>
      ) : null}
    </div>
  );
}
