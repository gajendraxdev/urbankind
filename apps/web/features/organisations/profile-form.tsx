"use client";
import { useEffect, useState } from "react";
import type { OrganisationDetails } from "@urbankind/shared";
import { ActionForm, TextArea, TextField, UploadField } from "@/components/forms";
import { LocationPicker } from "@/components/location-picker";
import { usePlatform } from "@/components/provider";
import { Select } from "@/components/select";
import { api } from "@/lib/api";
import type { LocationChoice } from "@/lib/location";
import { ExternalLinksEditor } from "@/features/profiles/external-links";
import { linksFromForm, listFromText } from "@/features/profiles/form-data";

export function OrganisationProfileForm({
  slug,
  onSaved,
}: {
  slug: string;
  onSaved: (result: Record<string, unknown>) => void;
}) {
  const { cities } = usePlatform();
  const [profile, setProfile] = useState<OrganisationDetails | null>(null);
  const [base, setBase] = useState<LocationChoice | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [conflicted, setConflicted] = useState(false);
  useEffect(() => {
    let active = true;
    setError("");
    api<{ profile: OrganisationDetails; revision: number }>(`/workspace/${slug}/profile`)
      .then((data) => {
        if (active) {
          setProfile(data.profile);
          setRevision(data.revision);
        }
      })
      .catch((error: Error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [slug, attempt]);
  if (error)
    return (
      <div className="banner bad" role="alert">
        <p>{error}</p>
        <button type="button" className="text-link" onClick={() => setAttempt(attempt + 1)}>
          Try again
        </button>
      </div>
    );
  if (!profile) return <div className="skeleton" aria-label="Loading organisation profile" />;
  const city = cities.find((city) => city.slug === profile.city);
  return (
    <>
      {conflicted ? (
        <div className="banner bad" role="alert">
          <p>
            Your edits are still in this form. Reload the latest profile to replace them with the
            saved version.
          </p>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setConflicted(false);
              setProfile(null);
              setBase(null);
              setAttempt((value) => value + 1);
            }}
          >
            Reload latest profile
          </button>
        </div>
      ) : null}
      <ActionForm
        title="Keep your story current."
        description="Build a clear, welcoming home for your work. Contact details entered here are public."
        path={`/organisations/${slug}`}
        method="PATCH"
        button="Save organisation profile"
        onSaved={onSaved}
        onConflict={() => setConflicted(true)}
        encode={(form) => {
          const values = Object.fromEntries(form);
          return {
            ...values,
            expectedRevision: revision,
            // Neighbourhood is also editable when no new base has been selected.
            city: base?.city.slug ?? profile.city,
            serviceAreas: listFromText(form.get("serviceAreas")),
            languages: listFromText(form.get("languages")),
            foundingYear: values.foundingYear ? Number(values.foundingYear) : null,
            links: linksFromForm(form),
          };
        }}
      >
        <p className="banner">
          Changing a reviewed organisation’s name, type or base requires a new identity review. Your
          public profile URL stays the same.
        </p>
        <TextField
          name="name"
          label="Organisation name"
          minLength={3}
          maxLength={100}
          defaultValue={profile.name}
        />
        <label className="field">
          Organisation type
          <Select name="kind" aria-label="Organisation type" defaultValue={profile.kind}>
            <option value="ngo">NGO</option>
            <option value="trust">Charitable trust</option>
            <option value="collective">Community collective</option>
            <option value="government">Government / public authority</option>
          </Select>
        </label>
        {city ? (
          <div className="field">
            Organisation base
            <LocationPicker field city={base?.city ?? city} cities={cities} onSelect={setBase} />
          </div>
        ) : null}
        <TextField
          name="neighbourhood"
          label="Neighbourhood"
          minLength={2}
          maxLength={80}
          defaultValue={profile.neighbourhood}
        />
        <TextField
          name="serviceAreas"
          label="Service areas (separate with commas)"
          required={false}
          maxLength={1200}
          defaultValue={profile.serviceAreas.join(", ")}
          placeholder="Areas where your team can offer support"
        />
        <p className="fine">
          Your base and service areas help people find you. They do not prevent your organisation
          contributing elsewhere.
        </p>
        <TextArea
          name="summary"
          label="Short introduction"
          minLength={15}
          maxLength={300}
          defaultValue={profile.summary}
        />
        <TextArea
          name="about"
          label="Your story and mission"
          maxLength={3000}
          defaultValue={profile.about}
        />
        <TextField
          name="focus"
          label="Areas of work"
          minLength={2}
          maxLength={100}
          defaultValue={profile.focus}
        />
        <div className="form-row">
          <UploadField name="logo" label="Organisation logo" defaultValue={profile.logo} />
          <UploadField name="cover" label="Cover photo" defaultValue={profile.cover} />
        </div>
        <fieldset className="profile-section">
          <legend>Public contact details</legend>
          <p className="fine">
            Use contact details your organisation has agreed to publish. Your personal login email
            is never copied here.
          </p>
          <div className="form-row">
            <TextField
              name="contactEmail"
              label="Public contact email"
              type="email"
              required={false}
              defaultValue={profile.contactEmail}
              maxLength={160}
            />
            <TextField
              name="contactPhone"
              label="Public contact phone"
              type="tel"
              required={false}
              defaultValue={profile.contactPhone}
              maxLength={40}
            />
          </div>
          <TextField
            name="publicAddress"
            label="Public office / contact address"
            required={false}
            defaultValue={profile.publicAddress}
          />
          <TextField
            name="website"
            label="Website"
            type="url"
            required={false}
            defaultValue={profile.website}
            maxLength={500}
            placeholder="https://your-organisation.org"
          />
        </fieldset>
        <div className="form-row">
          <TextField
            name="foundingYear"
            label="Founding year (optional)"
            type="number"
            required={false}
            defaultValue={profile.foundingYear ?? ""}
            maxLength={4}
            min={1800}
            max={new Date().getFullYear()}
            step={1}
          />
          <TextField
            name="languages"
            label="Languages (separate with commas)"
            required={false}
            maxLength={700}
            defaultValue={profile.languages.join(", ")}
          />
        </div>
        <ExternalLinksEditor allowMembers initial={profile.links} />
      </ActionForm>
    </>
  );
}
