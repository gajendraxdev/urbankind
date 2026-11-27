"use client";
import { useState } from "react";
import {
  availabilityLabels,
  profileContentFromAccount,
  type ProfileContent,
} from "@urbankind/shared";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";
import { ActionForm, TextArea, TextField } from "@/components/forms";
import { Select } from "@/components/select";
import { CausePicker } from "@/components/cause-picker";
import { LocationPicker } from "@/components/location-picker";
import { usePlatform } from "@/components/provider";
import type { LocationChoice } from "@/lib/location";
import { ExternalLinksEditor } from "./external-links";
import { linksFromForm, listFromText } from "./form-data";
import { ProfilePhotoEditor } from "./profile-photo-editor";

export function PersonalProfileForm() {
  const { user } = usePlatform();
  if (!user) return null;
  return <ProfileEditor key={user.id} initial={profileContentFromAccount(user)} />;
}
function ProfileEditor({ initial }: { initial: ProfileContent }) {
  const { cities, refresh } = usePlatform();
  const [base, setBase] = useState(initial),
    [version, setVersion] = useState(0),
    [home, setHome] = useState<LocationChoice | null>(null),
    [conflict, setConflict] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const city = home?.city ?? cities.find((c) => c.slug === base.city);
  async function reload() {
    setLoading(true);
    setError("");
    try {
      const me = await api<Me>("/me");
      if (!me.user) throw new Error("Sign in again before editing your profile.");
      setBase(profileContentFromAccount(me.user));
      setHome(null);
      setVersion((v) => v + 1);
      setConflict(false);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reload your details.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="profile-editor-stack">
      <ProfilePhotoEditor />
      {conflict ? (
        <div className="banner bad" role="alert">
          <p>
            Your details changed in another tab. Your draft is still here. Reloading replaces it
            with the latest saved details.
          </p>
          <button
            type="button"
            className="text-link"
            disabled={loading}
            onClick={() => void reload()}
          >
            Reload profile details
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="banner bad" role="alert">
          {error}
        </p>
      ) : null}
      <ActionForm
        key={version}
        ariaLabel="Edit profile"
        path="/me/profile/details"
        method="PATCH"
        button="Save profile"
        stickyActions
        disabled={loading}
        onConflict={() => setConflict(true)}
        onSaved={(result) => {
          setBase(result.details as ProfileContent);
          void refresh();
        }}
        encode={(form) => ({
          expected: base,
          details: {
            ...Object.fromEntries(form),
            skills: listFromText(form.get("skills")),
            languages: listFromText(form.get("languages")),
            links: linksFromForm(form),
          },
        })}
      >
        <fieldset className="profile-section">
          <legend>About you</legend>
          <TextField
            name="name"
            label="Your name"
            minLength={2}
            maxLength={80}
            defaultValue={base.name}
          />
          <TextArea
            name="bio"
            label="Bio"
            required={false}
            minLength={0}
            maxLength={600}
            defaultValue={base.bio}
            placeholder="A little about you and what you care about"
          />
        </fieldset>
        <fieldset className="profile-section">
          <legend>Your community</legend>
          {city ? <LocationPicker field city={city} cities={cities} onSelect={setHome} /> : null}
          <input type="hidden" name="city" value={city?.slug ?? base.city} />
          <TextField
            key={home?.city.slug ?? "initial"}
            name="neighbourhood"
            label="Neighbourhood (optional)"
            required={false}
            maxLength={80}
            defaultValue={home?.neighbourhood ?? base.neighbourhood}
          />
          <label className="field">
            I’m here as a
            <Select name="role" aria-label="Participation role" defaultValue={base.role}>
              <option value="citizen">Citizen</option>
              <option value="volunteer">Volunteer</option>
              <option value="organisation">Organisation</option>
            </Select>
          </label>
          <CausePicker defaultValue={base.interests} />
        </fieldset>
        <fieldset className="profile-section">
          <legend>Skills and availability</legend>
          <div className="form-row">
            <TextField
              name="skills"
              label="Skills (separate with commas)"
              required={false}
              maxLength={700}
              defaultValue={base.skills.join(", ")}
              placeholder="Gardening, teaching, design"
            />
            <TextField
              name="languages"
              label="Languages (separate with commas)"
              required={false}
              maxLength={700}
              defaultValue={base.languages.join(", ")}
              placeholder="English, Hindi, Marathi"
            />
          </div>
          <label className="field">
            Volunteering availability
            <Select
              name="availability"
              aria-label="Volunteering availability"
              defaultValue={base.availability}
            >
              {Object.entries(availabilityLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
        </fieldset>
        <ExternalLinksEditor initial={base.links} />
      </ActionForm>
    </div>
  );
}
