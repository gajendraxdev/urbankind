"use client";
import { Select } from "@/components/select";
import { ActionForm, TextArea, TextField, UploadField } from "@/components/forms";
import { usePlatform } from "@/components/provider";
import { EmptyState, PageHeading } from "@/components/ui";
import Link from "next/link";
import { useState } from "react";
import { LocationPicker } from "@/components/location-picker";
import type { LocationChoice } from "@/lib/location";
export function OrganisationRegistration() {
  const { user, cities, city, loading } = usePlatform();
  const [base, setBase] = useState<LocationChoice | null>(null);
  if (loading) return <div className="skeleton" />;
  if (!user)
    return (
      <EmptyState
        icon="building"
        title="Good work deserves a community."
        description="Create an account to register your NGO, trust, community organisation or public authority."
        href="/signup?next=%2Forganisations%2Fnew"
        label="Create your account"
      />
    );
  return (
    <>
      <PageHeading
        module="connect"
        eyebrow="FOR ORGANISATIONS"
        title="Bring your purpose to the city."
        description="Create a public home for your work, connect with volunteers and make your impact visible."
      />
      <div className="report-layout">
        <ActionForm
          path="/organisations"
          title="Meet your organisation"
          button="Create organisation"
          redirect="/workspace?organisation=:slug"
        >
          <TextField name="name" label="Organisation name" minLength={3} maxLength={100} />
          <div className="form-row">
            <label className="field">
              Organisation type
              <Select aria-label="Organisation type" name="kind">
                <option value="ngo">NGO</option>
                <option value="trust">Charitable trust</option>
                <option value="collective">Community collective</option>
                <option value="government">Government / public authority</option>
              </Select>
            </label>
            <div className="field">
              Organisation base
              <LocationPicker field city={base?.city ?? city} cities={cities} onSelect={setBase} />
              <input type="hidden" name="city" value={base?.city.slug ?? city.slug} />
            </div>
          </div>
          <TextField name="neighbourhood" label="Neighbourhood" minLength={2} maxLength={80} />
          <TextField
            name="focus"
            label="Your areas of work"
            placeholder="Environment, accessibility, community welfare…"
            minLength={2}
            maxLength={100}
          />
          <TextArea name="summary" label="A short introduction" minLength={15} maxLength={300} />
          <TextArea name="about" label="Your story and mission" minLength={20} maxLength={3000} />
          <TextField
            name="website"
            label="Website (optional)"
            type="url"
            placeholder="https://your-organisation.org"
            required={false}
          />
          <UploadField name="cover" label="Organisation cover photo" />
        </ActionForm>
        <aside className="report-sidebar">
          <div className="panel">
            <h3>A home for your impact.</h3>
            <ul className="check-list">
              <li>Showcase your work</li>
              <li>Adopt suitable issues anywhere</li>
              <li>Create volunteer missions</li>
              <li>Publish progress updates</li>
            </ul>
            <p>
              New profiles are unverified. You can request a review from your workspace. Fundraising
              campaigns require verification. Public authorities must submit their identity and
              service scope from the Authority section before handling reports.
            </p>
            <Link className="text-link" href="/organisations">
              Explore organisations
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
