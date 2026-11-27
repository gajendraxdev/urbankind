"use client";
import Link from "next/link";
import { availabilityLabels } from "@urbankind/shared";
import { ActionForm, TextArea, TextField, UploadField } from "@/components/forms";
import { Select } from "@/components/select";
import { usePlatform } from "@/components/provider";
import { ExternalLinksEditor } from "./external-links";
import { linksFromForm, listFromText } from "./form-data";

export function PersonalProfileForm() {
  const { user, refresh } = usePlatform();
  if (!user) return null;
  const profile = user.profile;
  return (
    <ActionForm
      path="/me/profile"
      method="PATCH"
      title="A little more about you."
      description="These details are optional. You decide when to publish your profile."
      button="Save profile details"
      onSaved={() => void refresh()}
      encode={(form) => ({
        ...Object.fromEntries(form),
        skills: listFromText(form.get("skills")),
        languages: listFromText(form.get("languages")),
        showCommunity: form.get("showCommunity") === "on",
        links: linksFromForm(form),
      })}
    >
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
