"use client";
import Link from "next/link";
import { useState } from "react";
import { availabilityLabels, type PersonalProfile } from "@urbankind/shared";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";
import { ActionForm, TextArea, TextField, UploadField } from "@/components/forms";
import { Select } from "@/components/select";
import { usePlatform } from "@/components/provider";
import { ExternalLinksEditor } from "./external-links";
import { linksFromForm, listFromText } from "./form-data";

export function PersonalProfileForm() {
  const { user, refresh } = usePlatform();
  if (!user) return null;
  return <PersonalProfileEditor key={user.id} initialProfile={user.profile} refresh={refresh} />;
}

function PersonalProfileEditor({
  initialProfile,
  refresh,
}: {
  initialProfile: PersonalProfile;
  refresh: () => Promise<void>;
}) {
  const [profile, setProfile] = useState(initialProfile);
  const [version, setVersion] = useState(0);
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState("");
  async function reloadLatest() {
    setReloading(true);
    setReloadError("");
    try {
      const current = await api<Me>("/me");
      if (!current.user) throw new Error("Sign in again before reloading your profile.");
      setProfile(current.user.profile);
      setVersion((value) => value + 1);
      void refresh();
    } catch (error) {
      setReloadError(error instanceof Error ? error.message : "Could not reload your profile.");
    } finally {
      setReloading(false);
    }
  }
  return (
    <ActionForm
      key={version}
      disabled={reloading}
      path="/me/profile"
      method="PATCH"
      title="Public profile"
      description="Add optional details and choose who can see your profile."
      button="Save profile details"
      onSaved={(result) => {
        setProfile(result.profile as PersonalProfile);
        void refresh();
      }}
      encode={(form) => ({
        ...Object.fromEntries(form),
        expectedRevision: profile.revision,
        skills: listFromText(form.get("skills")),
        languages: listFromText(form.get("languages")),
        showCommunity: form.get("showCommunity") === "on",
        links: linksFromForm(form),
      })}
    >
      <details className="profile-reload-help">
        <summary>Edited your profile in another tab?</summary>
        <p className="fine">
          Edits from another tab are protected. Reloading replaces the edits in this form with your
          latest saved profile.
        </p>
        <button
          type="button"
          className="text-link"
          disabled={reloading}
          onClick={() => void reloadLatest()}
        >
          {reloading ? "Reloading…" : "Reload latest profile"}
        </button>
        {reloadError ? (
          <p className="banner bad" role="alert">
            {reloadError}
          </p>
        ) : null}
      </details>
      <UploadField name="avatar" label="Profile photo" defaultValue={profile.avatar} />
      <TextArea
        name="bio"
        label="Your bio"
        defaultValue={profile.bio}
        required={false}
        minLength={0}
        maxLength={600}
        placeholder="What brings you to your community?"
      />
      <div className="form-row">
        <TextField
          name="skills"
          label="Skills (separate with commas)"
          defaultValue={profile.skills.join(", ")}
          required={false}
          maxLength={700}
          placeholder="Gardening, teaching, design"
        />
        <TextField
          name="languages"
          label="Languages (separate with commas)"
          defaultValue={profile.languages.join(", ")}
          required={false}
          maxLength={700}
          placeholder="English, Hindi, Marathi"
        />
      </div>
      <label className="field">
        Volunteering availability
        <Select
          name="availability"
          defaultValue={profile.availability}
          aria-label="Volunteering availability"
        >
          {Object.entries(availabilityLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </label>
      <fieldset className="profile-section">
        <legend>You choose what to share</legend>
        <label className="field">
          Profile visibility
          <Select
            name="visibility"
            defaultValue={profile.visibility}
            aria-label="Profile visibility"
          >
            <option value="private">Private — only I can view my profile</option>
            <option value="public">Public — anyone with the link can view it</option>
          </Select>
        </label>
        <label className="checkbox-label">
          <input type="checkbox" name="showCommunity" defaultChecked={profile.showCommunity} />
          Include my approximate community on my public profile
        </label>
        <p className="fine">
          A public profile shares your name, photo, bio, causes, skills, languages, availability and
          individually published links. Your login email, neighbourhood and account permissions stay
          private. Keep sensitive details out of your bio and photo.
        </p>
        {profile.visibility === "public" ? (
          <Link className="text-link" href={`/people/${profile.publicId}`}>
            View your public profile ↗
          </Link>
        ) : (
          <p className="fine">Your profile is currently private.</p>
        )}
      </fieldset>
      <ExternalLinksEditor initial={profile.links} />
    </ActionForm>
  );
}
