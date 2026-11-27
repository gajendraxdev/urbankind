"use client";
import { Select } from "@/components/select";
import { AuthorityWorkspace } from "./authority";
import { OrganisationProfileForm } from "./profile-form";
import { SectionNavigation } from "@/components/section-navigation";
import { Icon } from "@/components/icons";
import { RetainedSections } from "@/components/retained-sections";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import { api } from "@/lib/api";

import { usePlatform } from "@/components/provider";

import { ActionForm, TextArea, TextField, UploadField } from "@/components/forms";

import { EmptyState, IssueCard, MissionCard, PageHeading } from "@/components/ui";

import { PinPicker } from "@/components/picker";
import { LocationPicker } from "@/components/location-picker";

import type { Issue, Mission, Org } from "@/lib/types";

type Data = { organisation: Org; issues: Issue[]; missions: Mission[] };

const tabs = [
  "Overview",
  "Missions",
  "Campaigns",
  "Resources",
  "Updates",
  "Team",
  "Verification",
  "Profile",
];

function BudgetFields() {
  const [items, setItems] = useState([{ label: "", estimate: 100 }]);
  return (
    <div className="form-stack">
      <h3>Where contributions will go</h3>
      {items.map((item, i) => (
        <div className="form-row" key={i}>
          <label className="field">
            Budget item
            <input
              required
              minLength={2}
              value={item.label}
              onChange={(e) =>
                setItems(items.map((v, n) => (n === i ? { ...v, label: e.target.value } : v)))
              }
            />
          </label>
          <label className="field">
            Estimated cost (₹)
            <input
              required
              type="number"
              min={1}
              max={1000000}
              value={item.estimate}
              onChange={(e) =>
                setItems(
                  items.map((v, n) => (n === i ? { ...v, estimate: Number(e.target.value) } : v)),
                )
              }
            />
          </label>
        </div>
      ))}
      <div className="actions">
        <button
          className="btn-quiet btn-small"
          type="button"
          disabled={items.length >= 20}
          onClick={() => setItems([...items, { label: "", estimate: 100 }])}
        >
          Add budget item
        </button>
        {items.length > 1 ? (
          <button type="button" className="text-link" onClick={() => setItems(items.slice(0, -1))}>
            Remove last item
          </button>
        ) : null}
      </div>
      <input type="hidden" name="items" value={JSON.stringify(items)} />
    </div>
  );
}

function MissionLocation({ citySlug }: { citySlug: string }) {
  const { cities } = usePlatform(),
    city = cities.find((c) => c.slug === citySlug) ?? cities[0],
    [pin, setPin] = useState({ lat: city.lat, lng: city.lng });
  return (
    <>
      <LocationPicker
        field
        city={city}
        cities={cities}
        onSelect={(choice) => setPin({ lat: choice.lat, lng: choice.lng })}
      />
      <PinPicker lat={pin.lat} lng={pin.lng} onPick={(lat, lng) => setPin({ lat, lng })} />
      <input type="hidden" name="lat" value={pin.lat} />
      <input type="hidden" name="lng" value={pin.lng} />
      <p className="fine">
        Search anywhere, then click the map to choose the exact meeting point. Your organisation’s
        base does not limit where you can organise.
      </p>
    </>
  );
}

export function OrganisationWorkspace() {
  const { user, loading } = usePlatform(),
    [selected, setSelected] = useState(""),
    [tab, setTab] = useState("Overview"),
    [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0),
    [workspaceNotice, setWorkspaceNotice] = useState("");
  const [resetKeys, setResetKeys] = useState<Record<string, number>>({});
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  useEffect(() => {
    if (user?.organisations.length && !selected) {
      const requested = new URLSearchParams(window.location.search).get("organisation");
      setSelected(
        user.organisations.find((o) => o.slug === requested)?.slug ?? user.organisations[0].slug,
      );
    }
  }, [user, selected]);

  useEffect(() => {
    setTab(
      user?.organisations.find((o) => o.slug === selected)?.kind === "government"
        ? "Authority"
        : "Overview",
    );
  }, [selected]);

  useEffect(() => {
    if (!selected) return;
    setData((current) => (current?.organisation.slug === selected ? current : null));
    setError("");
    const controller = new AbortController();
    api<Data>(`/organisations/${selected}`, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [selected, version]);

  if (loading) return <div className="skeleton" />;

  if (!user)
    return (
      <EmptyState
        icon="briefcase"
        title="Your organisation’s home base."
        description="Sign in to manage your organisation, organise missions and bring your community together."
        href="/login?next=%2Fworkspace"
        label="Sign in"
      />
    );

  if (!user.organisations.length)
    return (
      <EmptyState
        icon="building"
        title="Good work starts here."
        description="Register your organisation to recruit volunteers, adopt local issues and share your impact."
        href="/organisations/new"
        label="Register an organisation"
      />
    );

  const org = data?.organisation.slug === selected ? data.organisation : undefined;
  const reload = () => setVersion((v) => v + 1);
  const membership = user.organisations.find((o) => o.slug === selected);

  return (
    <>
      <PageHeading
        module="connect"
        title="Organisation workspace"
        description="Manage your organisation’s issues, activities and team."
        action={
          <Link href="/organisations/new" className="btn-quiet">
            Add organisation
          </Link>
        }
      />
      <div className="filter-bar">
        <label className="field">
          Managing
          <Select
            aria-label="Managing organisation"
            value={selected}
            onValueChange={(value) => {
              setSelected(value);
              setTab("Overview");
              setWorkspaceNotice("");
            }}
          >
            {user.organisations.map((o) => (
              <option key={o.slug} value={o.slug}>
                {o.name}
              </option>
            ))}
          </Select>
        </label>
        {org ? (
          <>
            <span className="pill">
              {org.verified
                ? "Verified organisation"
                : org.verificationStatus === "pending"
                  ? "Verification pending"
                  : "Not yet verified"}
            </span>
            <Link className="text-link" href={`/organisations/${org.slug}`}>
              View public profile
            </Link>
          </>
        ) : null}
      </div>
      <SectionNavigation
        label="Workspace section"
        panelId="workspace-content"
        value={tab}
        onChange={setTab}
        options={
          user.organisations.find((o) => o.slug === selected)?.role === "member"
            ? org?.kind === "government"
              ? ["Authority"]
              : ["Overview"]
            : org?.kind === "government"
              ? ["Authority", ...tabs.filter((t) => !["Overview", "Verification"].includes(t))]
              : tabs
        }
      />
      {error ? (
        <div className="banner bad" role="alert">
          <p>{error}</p>
          <button type="button" className="text-link" onClick={reload}>
            Retry loading workspace
          </button>
        </div>
      ) : null}
      {workspaceNotice ? (
        <p className="banner" role="status">
          {workspaceNotice}
        </p>
      ) : null}
      {(!data || data.organisation.slug !== selected) && !error ? (
        <div className="skeleton" />
      ) : data?.organisation.slug === selected ? (
        <RetainedSections id="workspace-content" value={tab} key={selected} resetKeys={resetKeys}>
          {(section) => {
            const reloadSection = () => {
              if (selectedRef.current !== selected) return;
              setResetKeys((previous) => ({
                ...previous,
                [section]: (previous[section] ?? 0) + 1,
              }));
              if (section !== "Profile") {
                setWorkspaceNotice(
                  section === "Updates" ? "Update published." : "Changes saved successfully.",
                );
              }
              reload();
            };
            return (
              <>
                {section === "Authority" && org?.kind === "government" ? (
                  <AuthorityWorkspace slug={selected} />
                ) : null}
                {section === "Overview" ? (
                  <>
                    <div className="stat-cards">
                      <div>
                        <span className="muted">Adopted issues</span>
                        <strong>{data.issues.length}</strong>
                      </div>
                      <div>
                        <span className="muted">Missions</span>
                        <strong>{data.missions.length}</strong>
                      </div>
                      <div>
                        <span className="muted">Volunteer registrations</span>
                        <strong>{data.missions.reduce((s, m) => s + m.volunteers, 0)}</strong>
                      </div>
                      <div>
                        <span className="muted">Verified resolutions</span>
                        <strong>
                          {data.issues.filter((i) => i.status === "verified_resolved").length}
                        </strong>
                      </div>
                    </div>
                    <div className="section-head">
                      <h2>Your adopted issues</h2>
                      <Link href="/explore">Find an issue to adopt</Link>
                    </div>
                    {data.issues.length ? (
                      data.issues.map((i) => <IssueCard issue={i} key={i.slug} />)
                    ) : (
                      <EmptyState
                        title="Find your next local cause."
                        description="Explore your city and adopt an issue your organisation can safely help resolve."
                        href="/explore"
                        label="Explore local issues"
                      />
                    )}
                    {user.organisations.find((o) => o.slug === selected)?.role !== "member" ? (
                      <div
                        className="workspace-quick-actions"
                        aria-label="Organisation quick actions"
                      >
                        {[
                          ["Missions", "Organise a mission", "mission"],
                          ["Updates", "Publish an update", "community"],
                          ["Profile", "Edit public profile", "building"],
                        ].map(([section, label, icon]) => (
                          <button type="button" key={section} onClick={() => setTab(section)}>
                            <Icon name={icon as "mission" | "community" | "building"} />
                            <span>{label}</span>
                            <Icon name="chevron" />
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                ) : null}

                {section === "Missions" ? (
                  <>
                    <div className="grid-2">
                      {data.missions.map((m) => (
                        <MissionCard key={m.slug} mission={m} />
                      ))}
                    </div>
                    <ActionForm
                      title="Bring people together."
                      description="Create a mission for an adopted issue or an independent community initiative."
                      path="/missions"
                      button="Publish mission"
                      onSaved={reloadSection}
                      encode={(f) => ({
                        ...Object.fromEntries(f),
                        issue: String(f.get("issue")) || undefined,
                        startsAt: new Date(String(f.get("startsAt"))).toISOString(),
                        goal: Number(f.get("goal")),
                        lat: Number(f.get("lat")),
                        lng: Number(f.get("lng")),
                      })}
                    >
                      <input type="hidden" name="organisation" value={selected} />
                      <TextField label="Mission title" name="title" minLength={8} maxLength={120} />
                      <TextArea label="What will you do together?" name="summary" />
                      <label className="field">
                        Related issue
                        <Select aria-label="Related issue" name="issue">
                          <option value="">Independent community initiative</option>
                          {data.issues
                            .filter((i) =>
                              ["action_planned", "in_progress", "reopened"].includes(i.status),
                            )
                            .map((i) => (
                              <option key={i.slug} value={i.slug}>
                                {i.title}
                              </option>
                            ))}
                        </Select>
                      </label>
                      <div className="form-row">
                        <TextField
                          label="Date and time (your local time)"
                          name="startsAt"
                          type="datetime-local"
                        />
                        <TextField
                          label="Volunteer places"
                          name="goal"
                          type="number"
                          defaultValue={20}
                          min={1}
                          max={1000}
                          step={1}
                        />
                      </div>
                      <div className="form-row">
                        <TextField
                          label="Neighbourhood"
                          name="neighbourhood"
                          minLength={2}
                          maxLength={80}
                        />
                        <TextField
                          label="Meeting point"
                          name="address"
                          minLength={4}
                          maxLength={200}
                        />
                      </div>
                      <MissionLocation citySlug={data.organisation.citySlug} />
                      <TextArea
                        label="Safety and participation instructions"
                        name="safety"
                        minLength={10}
                        maxLength={1000}
                      />
                      <TextField
                        name="bring"
                        label="What should volunteers bring?"
                        required={false}
                        maxLength={500}
                      />
                      <UploadField label="Mission cover photo" />
                    </ActionForm>
                  </>
                ) : null}

                {section === "Campaigns" ? (
                  <>
                    {data.missions
                      .filter((m) => m.campaign)
                      .map((m) => (
                        <div className="panel" key={m.slug}>
                          <h3>{m.campaign!.title}</h3>
                          <p className="fine">Demonstration campaign · No payments collected</p>
                          <Link className="text-link" href={`/give/${m.campaign!.slug}`}>
                            View campaign
                          </Link>
                        </div>
                      ))}
                    {!org?.verified ? (
                      <EmptyState
                        icon="shield"
                        title="Build trust before fundraising."
                        description="Request organisation verification first. Campaign contributions are simulated; no payments will be collected."
                      />
                    ) : (
                      <ActionForm
                        title="Support a specific change."
                        path="/campaigns"
                        button="Publish demonstration campaign"
                        onSaved={reloadSection}
                        encode={(f) => ({
                          ...Object.fromEntries(f),
                          items: JSON.parse(String(f.get("items"))),
                        })}
                      >
                        <input type="hidden" name="organisation" value={selected} />
                        <TextField
                          label="Campaign title"
                          name="title"
                          minLength={8}
                          maxLength={120}
                        />
                        <TextArea
                          label="What will the support make possible?"
                          name="summary"
                          maxLength={1000}
                        />
                        <label className="field">
                          Community mission
                          <Select aria-label="Community mission" name="mission" required>
                            {data.missions.map((m) => (
                              <option key={m.slug} value={m.slug}>
                                {m.title}
                              </option>
                            ))}
                          </Select>
                        </label>
                        <BudgetFields />
                        <p className="banner">
                          This publishes a demonstration fundraising campaign. No real payments are
                          collected.
                        </p>
                      </ActionForm>
                    )}
                  </>
                ) : null}

                {section === "Resources" ? (
                  <>
                    <ResourceOverview slug={selected} />
                    <ActionForm
                      title="Give what you can. Ask for what you need."
                      description="Invite material donations or skilled help. Pledges are commitments, not confirmed deliveries."
                      path="/resource-requests"
                      button="Publish request"
                      onSaved={reloadSection}
                      encode={(f) => ({
                        ...Object.fromEntries(f),
                        quantity: Number(f.get("quantity")),
                      })}
                    >
                      <input type="hidden" name="organisation" value={selected} />
                      <label className="field">
                        Contribution type
                        <Select aria-label="Contribution type" name="kind">
                          <option value="resources">Materials and resources</option>
                          <option value="skills">Professional skills</option>
                        </Select>
                      </label>
                      <TextField
                        name="title"
                        label="What do you need?"
                        minLength={5}
                        maxLength={120}
                      />
                      <TextArea name="description" label="How will this help your community?" />
                      <div className="form-row">
                        <TextField
                          name="quantity"
                          label="Quantity needed"
                          type="number"
                          defaultValue={10}
                          min={1}
                          max={10000}
                          step={1}
                        />
                        <TextField
                          name="unit"
                          label="Unit"
                          placeholder="Books, pairs of gloves, hours…"
                          minLength={2}
                          maxLength={40}
                        />
                      </div>
                    </ActionForm>
                  </>
                ) : null}

                {section === "Updates" ? (
                  <ActionForm
                    title="Tell the story of your work."
                    description="Share progress, invite volunteers or celebrate a community milestone."
                    path="/posts"
                    button="Publish update"
                    onSaved={reloadSection}
                  >
                    <input type="hidden" name="organisation" value={selected} />
                    <TextArea
                      name="body"
                      label="What would you like to share?"
                      minLength={10}
                      maxLength={3000}
                    />
                    <UploadField label="Photo from your work (optional)" />
                  </ActionForm>
                ) : null}

                {section === "Team" ? (
                  <>
                    {membership?.role === "owner" ? (
                      <ActionForm
                        title="Good work is a team effort."
                        description="Add an existing UrbanKind account to your team. Only the organisation owner can change membership."
                        path={`/organisations/${selected}/members`}
                        button="Add team member"
                        onSaved={reloadSection}
                      >
                        <TextField name="email" label="Team member’s email" type="email" />
                        <label className="field">
                          Role
                          <Select aria-label="Team member role" name="role">
                            <option value="member">Member</option>
                            <option value="admin">
                              Manager — manage missions and organisation content
                            </option>
                          </Select>
                        </label>
                      </ActionForm>
                    ) : (
                      <p className="fine">
                        Only the organisation owner can add or change team members.
                      </p>
                    )}
                    <TeamList slug={selected} />
                  </>
                ) : null}

                {section === "Verification" ? (
                  <>
                    <div className="panel">
                      <h2>Trust, with a clear process.</h2>
                      <p className="section-subtitle">
                        Status: <strong>{org?.verificationStatus}</strong>. A platform administrator
                        reviews your registration details. Verification establishes organisation
                        identity, not government endorsement.
                      </p>
                    </div>
                    {!org?.verified ? (
                      <ActionForm
                        title="Request a verification review."
                        path={`/organisations/${selected}/verification`}
                        button="Submit for review"
                        onSaved={reloadSection}
                      >
                        <TextField
                          name="registrationNumber"
                          label="Registration number"
                          minLength={4}
                          maxLength={120}
                        />
                        <TextArea
                          name="note"
                          label="Where can your registration be independently verified?"
                          placeholder="Provide the official registry link and details an administrator can use to check your organisation."
                          minLength={20}
                        />
                      </ActionForm>
                    ) : null}
                  </>
                ) : null}

                {section === "Profile" ? (
                  <OrganisationProfileForm
                    slug={selected}
                    onSaved={(result) => {
                      setWorkspaceNotice(
                        result.reviewRequired
                          ? "Profile saved. Identity details changed; submit a new review from the Verification or Authority section."
                          : "Organisation profile saved.",
                      );
                      reloadSection();
                    }}
                  />
                ) : null}
              </>
            );
          }}
        </RetainedSections>
      ) : null}
    </>
  );
}

function TeamList({ slug }: { slug: string }) {
  const [data, setData] = useState<{
    members: { display_name: string; role: string }[];
    volunteers: { display_name: string; title: string }[];
  } | null>(null);
  useEffect(() => {
    api<{
      members: { display_name: string; role: string }[];
      volunteers: { display_name: string; title: string }[];
    }>(`/workspace/${slug}/team`)
      .then(setData)
      .catch(() => {});
  }, [slug]);
  return data ? (
    <div className="grid-2">
      <div className="panel">
        <h2>Your team</h2>
        {data.members.map((m, i) => (
          <div className="settings-row" key={i}>
            <strong>{m.display_name}</strong>
            <span className="pill">{m.role}</span>
          </div>
        ))}
      </div>
      <div className="panel">
        <h2>Volunteer registrations</h2>
        {data.volunteers.length ? (
          data.volunteers.map((m, i) => (
            <div className="settings-row" key={i}>
              <div>
                <strong>{m.display_name}</strong>
                <p>{m.title}</p>
              </div>
            </div>
          ))
        ) : (
          <p className="muted">Volunteer registrations will appear here.</p>
        )}
      </div>
    </div>
  ) : null;
}

function ResourceOverview({ slug }: { slug: string }) {
  const [data, setData] = useState<{
    requests: { id: number; title: string; quantity: number; unit: string }[];
    pledges: { request_id: number; quantity: number; note: string; display_name: string }[];
  } | null>(null);
  useEffect(() => {
    api<{
      requests: { id: number; title: string; quantity: number; unit: string }[];
      pledges: { request_id: number; quantity: number; note: string; display_name: string }[];
    }>(`/workspace/${slug}/resources`)
      .then(setData)
      .catch(() => {});
  }, [slug]);
  return data?.requests.length ? (
    <div className="detail">
      {data.requests.map((r) => (
        <div className="panel" key={r.id}>
          <h2>{r.title}</h2>
          <p className="fine">
            Requested: {r.quantity} {r.unit}. Pledges are commitments, not confirmation of delivery.
          </p>
          {data.pledges
            .filter((p) => p.request_id === r.id)
            .map((p, i) => (
              <div className="settings-row" key={i}>
                <div>
                  <strong>
                    {p.display_name} · {p.quantity} {r.unit}
                  </strong>
                  <p>{p.note}</p>
                </div>
              </div>
            ))}
        </div>
      ))}
    </div>
  ) : null;
}
