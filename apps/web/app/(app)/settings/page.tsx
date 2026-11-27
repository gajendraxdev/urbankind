import { ProfileForm } from "@/components/auth-forms";
import { PageHeading } from "@/components/ui";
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
        <aside className="panel preference-note">
          <span className="kicker">ROOTED LOCALLY. OPEN TO EVERYWHERE.</span>
          <h2>A starting point, never a boundary.</h2>
          <p>
            Your home community helps you discover nearby activity. You can share a report, join a
            mission or help an organisation in any location.
          </p>
          <p className="fine">
            Your browser asks before sharing your device location. Public reports show the location
            you choose for the issue.
          </p>
        </aside>
      </div>
    </>
  );
}
