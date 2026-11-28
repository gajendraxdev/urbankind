import type { HomePayload } from "@/lib/types";
import Link from "next/link";
import { Photo } from "./photo";
import { Icon } from "./icons";
import { SiteHeader } from "./site-header";
import { Brand, MissionCard } from "./ui";
import { ModuleLinks } from "./civic-icons";
import { LegalLinks } from "./legal-links";
import { SocialLinks } from "./social-links";
export function Landing({ home }: { home: HomePayload | null; campaign?: unknown }) {
  return (
    <>
      <SiteHeader />
      <main className="marketing">
        <section className="landing-hero marketing-wrap">
          <div className="landing-hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-mark">✳</span> THE FUTURE IS LOCAL
            </div>
            <h1>
              A better city.
              <br />
              Starts with <em>us.</em>
            </h1>
            <p>
              The street you walk. The park you love. The neighbourhood you call home. Turn the
              things you care about into change you can see.
            </p>
            <div className="actions">
              <Link href="/city" className="btn">
                Find your community
              </Link>
              <Link href="/report" className="text-link">
                Report an issue
              </Link>
            </div>
            <div className="hero-people">
              <div className="avatar-stack" aria-hidden="true">
                <span>
                  <Icon name="user" />
                </span>
                <span>
                  <Icon name="volunteer" />
                </span>
                <span>
                  <Icon name="building" />
                </span>
              </div>
              <span className="hero-people-caption">
                <span>Citizens. Volunteers. Organisations.</span>
                <strong>One shared purpose.</strong>
              </span>
            </div>
          </div>
          <div className="hero-art">
            <div className="hero-photo-main">
              <Photo
                src="/media/cleanup.jpg"
                alt="Illustrative community clean-up"
                size="detail"
                loading="eager"
                fetchPriority="high"
              />
              <div className="photo-caption">Good things happen when we show up.</div>
            </div>
            <div className="hero-photo-small">
              <Photo src="/media/park.jpg" alt="A green community park" loading="eager" />
            </div>
            <div className="art-sticker">
              <Icon name="heart" />
              <span>
                A little care.
                <br />
                <strong>A lasting change.</strong>
              </span>
            </div>
            <span className="art-flower" aria-hidden="true">
              ✳
            </span>
            <span className="photo-disclosure">Illustrative community photography</span>
          </div>
        </section>
        <section className="belief-band">
          <p>More than reporting problems.</p>
          <strong>A place to build possibilities.</strong>
          <span>Notice it. Share it. Change it. Together.</span>
        </section>
        <section className="marketing-wrap marketing-section" id="how">
          <div className="section-intro">
            <div>
              <p className="kicker">SMALL STEPS. REAL POSSIBILITY.</p>
              <h2>
                From “someone should”
                <br />
                to <em>“let’s do this.”</em>
              </h2>
            </div>
            <p>
              You don’t have to change the whole city.
              <br />
              Start with your corner of it.
            </p>
          </div>
          <div className="how-grid">
            {(
              [
                [
                  "Notice something?",
                  "A broken footpath, an overflowing bin, a park that needs care. A photo and a pin give it a place to be heard.",
                ],
                [
                  "Find your people.",
                  "Connect with neighbours and local organisations who care about the same places you do.",
                ],
                [
                  "Make change happen.",
                  "Join a mission, share your skills, or bring what’s needed. Community action starts with showing up.",
                ],
                [
                  "See the difference.",
                  "Follow progress, review before-and-after evidence, and help independently verify what changed.",
                ],
              ] as const
            ).map(([title, body], index) => (
              <article className="how-item" key={title}>
                <span className="how-step" aria-label={`Step ${index + 1}`}>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
          <div className="module-section-intro">
            <h3>Six ways to make a difference.</h3>
            <p className="muted">From the first report to visible community progress.</p>
          </div>
          <ModuleLinks />
        </section>
        <section className="marketing-wrap marketing-section">
          <div className="discovery-story">
            <div className="discovery-photo">
              <Photo
                src="/media/park-litter.jpg"
                alt="Illustrative photo of litter near a public park"
                size="detail"
              />
              <span className="image-chip">A place worth caring for</span>
            </div>
            <div>
              <p className="kicker">YOUR NEIGHBOURHOOD, IN FOCUS</p>
              <h2>
                See what’s happening.
                <br />
                <em>Be part of what’s next.</em>
              </h2>
              <p>
                Explore local issues on the map, follow the work, and discover opportunities to
                help. Every report is a starting point for a conversation with your community.
              </p>
              <ul className="check-list">
                <li>
                  <Icon name="check" />
                  Photo reports with precise location
                </li>
                <li>
                  <Icon name="check" />
                  Nearby reports, so every voice adds up
                </li>
                <li>
                  <Icon name="check" />
                  Visible progress and community verification
                </li>
              </ul>
              <Link className="btn" href="/explore">
                Explore your city
              </Link>
            </div>
          </div>
        </section>
        <section className="organisation-band" id="organisations">
          <div className="marketing-wrap organisation-story">
            <div>
              <p className="kicker">FOR THE PEOPLE MAKING A DIFFERENCE</p>
              <h2>
                Your work deserves
                <br />
                <em>a wider circle.</em>
              </h2>
              <p>
                NGOs, trusts and community groups: tell your story, find volunteers, organise
                missions and show the impact of your work. We’ll help your community find you.
              </p>
              <div className="actions">
                <Link className="btn" href="/organisations/new">
                  Register your organisation
                </Link>
                <Link className="text-link" href="/organisations">
                  Meet local organisations
                </Link>
              </div>
            </div>
            <div className="org-feature-visual">
              <Photo
                src="/media/footpath.jpg"
                alt="Illustrative neighbourhood footpath"
                size="detail"
              />
              <div className="org-feature-note">
                <span className="feature-icon">
                  <Icon name="community" />
                </span>
                <strong>
                  Good work.
                  <br />
                  Better connected.
                </strong>
                <p>
                  People, purpose and progress.
                  <br />
                  All in one place.
                </p>
              </div>
            </div>
          </div>
        </section>
        {home?.missions.length ? (
          <section className="marketing-wrap marketing-section">
            <div className="section-intro">
              <div>
                <p className="kicker">GIVE A LITTLE OF YOUR TIME</p>
                <h2>Your next good thing.</h2>
              </div>
              <Link className="text-link" href="/missions">
                Discover missions
              </Link>
            </div>
            <div className="grid-2">
              {home.missions.slice(0, 2).map((m) => (
                <MissionCard key={m.slug} mission={m} />
              ))}
            </div>
          </section>
        ) : null}
        <section className="marketing-wrap marketing-section">
          <div className="landing-cta">
            <p className="kicker">THIS IS YOUR CITY, TOO.</p>
            <h2>
              Care is a good start.
              <br />
              Let’s take it <em>somewhere.</em>
            </h2>
            <p>Start where you are. Find your people. Make your first small move.</p>
            <Link className="btn-mint" href="/signup">
              Be part of UrbanKind
            </Link>
          </div>
        </section>
      </main>
      <footer className="marketing-wrap foot">
        <div>
          <Brand />
          <p>Better cities. Built together.</p>
          <SocialLinks />
        </div>
        <div>
          <Link href="/explore">Explore</Link>
          <Link href="/missions">Volunteer</Link>
          <Link href="/organisations">Organisations</Link>
          <Link href="/signup">Join the community</Link>
        </div>
        <p className="footer-note">
          An independent civic impact network. Community reports are not official municipal
          complaints. Give your time, share your skills and help communities move forward.
        </p>
        <LegalLinks />
        <small>
          © {new Date().getFullYear()} UrbanKind. A little more kind, a little more urban.
        </small>
      </footer>
    </>
  );
}
