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
