import { Discussion } from "@/features/community/discussion";
import { Icon } from "@/components/icons";
import { MutationButton } from "@/components/mutation";
import { when } from "@/lib/format";
import { api } from "@/lib/server-api";
import type { Mission } from "@/lib/types";
import Link from "next/link";
import { PlaceMap } from "@/components/place-map";

export default async function MissionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { mission: m, viewer } = await api<{ mission: Mission; viewer: { joined: boolean } }>(
    `/missions/${slug}`,
  );
  const open =
    m.status === "open" && m.volunteers < m.goal && new Date(m.startsAt ?? 0) > new Date();
  return (
    <>
      <div className="detail-header">
        <Link className="text-link" href="/missions">
          All volunteer missions
        </Link>
        <p className="kicker">{m.neighbourhood} · COMMUNITY MISSION</p>
        <h1>{m.title}</h1>
        <div className="pills">
          <span className="pill">
            {m.status === "completed"
              ? "Completed"
              : open
                ? "Open for volunteers"
                : "Registration closed"}
          </span>
          {m.demo ? <span className="demo-label">Demo mission</span> : null}
        </div>
        <p className="lede">{m.summary}</p>
      </div>
      <div className="detail-columns">
        <div className="detail">
          {m.photo ? (
            <img
              className="detail-photo"
              src={m.photo}
              alt={m.demo ? "Illustrative mission scene" : m.title}
            />
          ) : null}
          <div className="panel form-stack">
            <h2>Good to know before you go.</h2>
            <div className="settings-row">
              <Icon name="flag" />
              <div>
                <strong>{when(m.startsAt)}</strong>
                <p>
                  {m.address}, {m.neighbourhood}
                </p>
              </div>
            </div>
            <h3>Stay safe, together.</h3>
            <p className="muted">{m.safety}</p>
            <h3>What to bring</h3>
            <p className="muted">
              {m.bring || "Your time and enthusiasm. Check with the organiser for anything else."}
            </p>
          </div>
          {m.issue ? (
            <Link className="panel" href={`/issues/${m.issue.slug}`}>
              <p className="kicker">THE ISSUE BEHIND THE MISSION</p>
              <h3>{m.issue.title}</h3>
            </Link>
          ) : null}
          <PlaceMap
            illustrative={m.demo}
            lat={m.lat}
            lng={m.lng}
            address={`${m.address}, ${m.neighbourhood}`}
            title="Mission meeting point"
          />
        </div>
        <div className="panel form-stack">
          <span className="feature-icon">
            <Icon name="community" />
          </span>
          <h2>A spot for you?</h2>
          <p className="muted">
            {m.volunteers} people have joined. {Math.max(0, m.goal - m.volunteers)} places
            remaining.
          </p>
          <div className="meter">
            <span style={{ width: `${Math.min(100, (m.volunteers / m.goal) * 100)}%` }} />
          </div>
          {m.demo ? (
            <p className="banner">
              Demo event · This fictional mission does not accept registrations.
            </p>
          ) : viewer.joined ? (
            <p className="banner">You’re on the list. Thank you for showing up.</p>
          ) : open ? (
            <MutationButton path="/missions/join" body={{ slug: m.slug }}>
              Count me in
            </MutationButton>
          ) : (
            <p className="banner">Registration is closed for this mission.</p>
          )}
          <div className="settings-row">
            <div>
              <p className="fine">ORGANISED BY</p>
              <Link className="text-link" href={`/organisations/${m.org.slug}`}>
                {m.org.name}
              </Link>
            </div>
          </div>
          {m.campaign ? (
            <Link className="btn-quiet" href={`/give/${m.campaign.slug}`}>
              Support this mission
            </Link>
          ) : null}
        </div>
      </div>
      {!m.demo ? <Discussion kind="mission" targetRef={m.slug} /> : null}
    </>
  );
}
