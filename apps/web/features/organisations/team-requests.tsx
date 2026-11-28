"use client";
import { membershipRoleLabel, type MembershipInbox } from "@urbankind/shared";
import { ActionForm, TextField } from "@/components/forms";
import { Select } from "@/components/select";
import { useState } from "react";
import { MembershipDecision } from "./membership-controls";

export function TeamRequests({
  slug,
  data,
  loading,
  onChanged,
}: {
  slug: string;
  data: MembershipInbox;
  loading: boolean;
  onChanged: () => void;
}) {
  const [notice, setNotice] = useState(""),
    [formVersion, setFormVersion] = useState(0);
  const saved = () => {
    onChanged();
  };
  return (
    <div className="form-stack">
      <ActionForm
        key={formVersion}
        title="Invite to your team"
        description="The recipient accepts before gaining access. Invitations expire after seven days."
        path={`/organisations/${slug}/invitations`}
        button="Send invitation"
        onSaved={() => {
          setNotice("Invitation created. Access starts after acceptance.");
          setFormVersion((v) => v + 1);
          saved();
        }}
        disabled={loading}
      >
        <TextField name="email" label="Email address" type="email" maxLength={254} />
        <label className="field">
          Team role
          <Select aria-label="Invitation role" name="role">
            <option value="member">Member</option>
            <option value="admin">Manager</option>
          </Select>
        </label>
      </ActionForm>
      <p className="fine" role="status">
        {notice}
      </p>
      {loading ? (
        <p role="status" className="fine">
          Loading invitations and requests…
        </p>
      ) : null}
      {data ? (
        <>
          <section className="panel form-stack">
            <h2>Join requests {data.requests.length ? `(${data.requests.length})` : ""}</h2>
            {!data.requests.length ? (
              <p className="muted">No requests awaiting review.</p>
            ) : (
              data.requests.map((r) => (
                <article className="membership-row" key={r.id}>
                  <div>
                    <strong>{r.name}</strong>
                    {r.message ? <p className="membership-message">{r.message}</p> : null}
                    <p className="fine">Requests member access</p>
                  </div>
                  <MembershipDecision
                    label={`Review ${r.name}'s request`}
                    path={`/organisations/${slug}/join-requests/${r.id}/respond`}
                    actions={[
                      { action: "approve", label: "Approve" },
                      { action: "decline", label: "Decline", quiet: true },
                    ]}
                    onSaved={() => {
                      setNotice("Join request updated.");
                      saved();
                    }}
                    disabled={loading}
                  />
                </article>
              ))
            )}
          </section>
          <section className="panel form-stack">
            <h2>Pending invitations</h2>
            {!data.invitations.length ? (
              <p className="muted">No pending invitations.</p>
            ) : (
              data.invitations.map((i) => (
                <article className="membership-row" key={i.id}>
                  <div>
                    <strong>{i.email}</strong>
                    <p className="fine">
                      {membershipRoleLabel(i.role)} · Expires{" "}
                      {new Date(i.expiresAt).toLocaleDateString()}
                    </p>
                  </div>
                  <MembershipDecision
                    label={`Cancel invitation to ${i.email}`}
                    path={`/organisations/${slug}/invitations/${i.id}/revoke`}
                    actions={[{ label: "Cancel invitation", quiet: true }]}
                    onSaved={() => {
                      setNotice("Invitation cancelled.");
                      saved();
                    }}
                    disabled={loading}
                  />
                </article>
              ))
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
