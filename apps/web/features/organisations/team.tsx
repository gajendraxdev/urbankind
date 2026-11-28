"use client";
import { InputControl } from "@/components/form-validation";
import { useState } from "react";
import { usePlatform } from "@/components/provider";
import { ActionForm } from "@/components/forms";
import { Select } from "@/components/select";
import { membershipRoleLabel, type MembershipTeam } from "@urbankind/shared";
import { TeamRequests } from "./team-requests";
import { useMembershipResource } from "./membership-controls";
export function TeamManagement({ slug, active = true }: { slug: string; active?: boolean }) {
  const { user, refresh } = usePlatform();
  const {
    data,
    error,
    loading,
    reload: reloadData,
  } = useMembershipResource<MembershipTeam>(`/workspace/${slug}/team`, { active });
  const [conflicted, setConflicted] = useState(false);
  const owner = data?.role === "owner";
  async function reload() {
    await refresh();
    setConflicted(false);
    reloadData();
  }
  return (
    <div className="form-stack">
      {owner && data?.membership ? (
        <TeamRequests
          slug={slug}
          data={data.membership}
          loading={loading || !!error}
          onChanged={() => void reload()}
        />
      ) : data ? (
        <p className="fine">Only the owner can invite people and approve join requests.</p>
      ) : null}
      {loading && data ? (
        <p className="fine" role="status">
          Refreshing team…
        </p>
      ) : null}
      {conflicted ? (
        <div className="banner bad" role="alert">
          <p>The team changed. Load its current members and roles before trying again.</p>
          <button type="button" className="text-link" onClick={() => void reload()}>
            Reload team
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="banner bad">
          {error}{" "}
          <button className="text-link" onClick={() => void reload()}>
            Reload team
          </button>
        </p>
      ) : null}
      {data ? (
        <>
          <section className="panel form-stack">
            <h2>Your team</h2>
            {data.members.map((m) => (
              <div className="team-member" key={m.id}>
                <div className="settings-row">
                  <strong>{m.display_name}</strong>
                  <span className="pill">{membershipRoleLabel(m.role)}</span>
                </div>
                {m.role !== "owner" && (owner || m.id === user?.profile.publicId) ? (
                  <details>
                    <summary>{owner ? "Manage access" : "Leave this team"}</summary>
                    {owner ? (
                      <ActionForm
                        key={`${m.id}:${m.role}:${data.revision}`}
                        ariaLabel={`Change role for ${m.display_name}`}
                        path={`/organisations/${slug}/members`}
                        button="Update role"
                        onSaved={() => void reload()}
                        onConflict={() => setConflicted(true)}
                        disabled={conflicted || loading || !!error}
                        encode={(f) => ({
                          member: m.id,
                          role: f.get("role"),
                          expectedRevision: data.revision,
                        })}
                      >
                        <label className="field">
                          Team role
                          <Select
                            aria-label={`Role for ${m.display_name}`}
                            name="role"
                            defaultValue={m.role}
                          >
                            <option value="member">Member</option>
                            <option value="admin">Manager</option>
                          </Select>
                        </label>
                      </ActionForm>
                    ) : null}
                    <ActionForm
                      path={`/organisations/${slug}/team`}
                      button={owner ? "Remove from team" : "Leave team"}
                      disabled={conflicted || loading || !!error}
                      onSaved={() => void reload()}
                      onConflict={() => setConflicted(true)}
                      encode={() => ({
                        action: owner ? "remove" : "leave",
                        member: m.id,
                        expectedRevision: data.revision,
                      })}
                    >
                      <label className="check-row">
                        <InputControl type="checkbox" required />
                        Confirm that this membership should end.
                      </label>
                    </ActionForm>
                    {owner ? (
                      <ActionForm
                        path={`/organisations/${slug}/team`}
                        button="Transfer ownership"
                        disabled={conflicted || loading || !!error}
                        onSaved={() => void reload()}
                        onConflict={() => setConflicted(true)}
                        encode={() => ({
                          action: "transfer",
                          member: m.id,
                          expectedRevision: data.revision,
                        })}
                      >
                        <p className="fine">
                          {m.display_name} becomes the owner. You remain a manager.
                        </p>
                        <label className="check-row">
                          <InputControl type="checkbox" required />I confirm this ownership
                          transfer.
                        </label>
                      </ActionForm>
                    ) : null}
                  </details>
                ) : null}
              </div>
            ))}
          </section>
          <section className="panel">
            <h2>Volunteer registrations</h2>
            {data.volunteers.length ? (
              data.volunteers.map((v, i) => (
                <div className="settings-row" key={`${v.title}-${i}`}>
                  <strong>{v.display_name}</strong>
                  <span>{v.title}</span>
                </div>
              ))
            ) : (
              <p className="muted">No volunteer registrations yet.</p>
            )}
          </section>
        </>
      ) : !error ? (
        <div className="skeleton" />
      ) : null}
    </div>
  );
}
