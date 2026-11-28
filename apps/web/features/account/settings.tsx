"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PersonalProfileForm } from "@/features/profiles/personal-profile-form";
import { DiscussionNotificationPreferences } from "@/features/community/notification-preferences";
import { WorkflowEmailPreferences } from "@/features/notifications/email-preferences";
import { PageHeading } from "@/components/ui";
import { SectionNavigation } from "@/components/section-navigation";
import { usePlatform } from "@/components/provider";
import { Icon } from "@/components/icons";
import { PrivacyRequests } from "./privacy-requests";
import { ProfilePrivacyForm } from "@/features/profiles/profile-privacy-form";
import { settingsSection, settingsSections as sections } from "@/lib/settings-navigation";

export function SettingsExperience() {
  const { user, loading } = usePlatform();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const requested = settingsSection(params.get("section"));
  const [section, setSection] = useState<string>(requested);
  useEffect(() => setSection(requested), [requested]);
  function change(next: string) {
    setSection(next);
    const nextParams = new URLSearchParams(params);
    nextParams.set("section", next);
    router.replace(`${path}?${nextParams}`, { scroll: false });
  }
  if (loading || !user) return <div className="skeleton" aria-label="Loading settings" />;
  return (
    <>
      <PageHeading
        icon="settings"
        title="Settings"
        description="Manage your profile, privacy and notification preferences."
        action={
          <Link className="text-link" href="/you/preview">
            Preview profile <Icon name="arrow-up-right" className="inline-arrow" />
          </Link>
        }
      />
      <SectionNavigation
        options={sections}
        value={section}
        onChange={change}
        label="Settings section"
        panelId="settings-content"
      />
      <div className="settings-content" id="settings-content" role="tabpanel" aria-label={section}>
        <div hidden={section !== "Edit profile"}>
          <PersonalProfileForm />
        </div>
        <div hidden={section !== "Notifications"}>
          <WorkflowEmailPreferences />
          <DiscussionNotificationPreferences />
        </div>
        <div hidden={section !== "Privacy"}>
          <ProfilePrivacyForm key={user.id} />
          <PrivacyRequests />
        </div>
        <div hidden={section !== "About"}>
          <section className="panel settings-legal" aria-labelledby="settings-legal-title">
            <h2 id="settings-legal-title">Privacy & terms</h2>
            <p>Read how UrbanKind handles your information and the guidelines for taking part.</p>
            <Link href="/privacy">
              <span>
                <strong>Privacy notice</strong>
                <small>How your information is handled</small>
              </span>
              <Icon name="arrow-up-right" />
            </Link>
            <Link href="/terms">
              <span>
                <strong>Terms of use</strong>
                <small>Guidelines for our community</small>
              </span>
              <Icon name="arrow-up-right" />
            </Link>
          </section>
        </div>
      </div>
    </>
  );
}
