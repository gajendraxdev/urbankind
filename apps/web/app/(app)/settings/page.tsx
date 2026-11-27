import { ProfileForm } from "@/components/auth-forms";
import { PageHeading } from "@/components/ui";
import Link from "next/link";
import { Icon } from "@/components/icons";
export default function Settings() {
  return (
    <>
      <PageHeading
        icon="settings"
        eyebrow="MAKE YOURSELF AT HOME"
        title="Your preferences. Your community."
        description="Update your profile and choose where your next good thing begins."
      />
      <div className="preferences-layout">
        <ProfileForm />
        <aside className="settings-aside">
          <section className="panel preference-note">
            <span className="kicker">ROOTED LOCALLY. OPEN TO EVERYWHERE.</span>
            <h2>A starting point, never a boundary.</h2>
            <p>
              Your home community helps you discover nearby activity. You can share a report, join a
              mission or help an organisation in any location.
            </p>
            <p className="fine">
              Your browser asks before sharing your device location. Public reports show the
              location you choose for the issue.
            </p>
          </section>
          <section className="panel settings-legal" aria-labelledby="settings-legal-title">
            <span className="feature-icon">
              <Icon name="shield" />
            </span>
            <h2 id="settings-legal-title">Privacy & terms</h2>
            <p>Understand your information, your choices and the guidelines for taking part.</p>
            <Link href="/privacy">
              <span>
                <strong>Privacy notice</strong>
                <small>How your information is handled</small>
              </span>
              <span aria-hidden="true">↗</span>
            </Link>
            <Link href="/terms">
              <span>
                <strong>Terms of use</strong>
                <small>Guidelines for our community</small>
              </span>
              <span aria-hidden="true">↗</span>
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
