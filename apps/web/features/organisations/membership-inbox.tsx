"use client";
import Link from "next/link";
import { useState } from "react";
import { usePlatform } from "@/components/provider";
import {
  membershipRoleLabel,
  type MembershipInvitation,
  type MembershipRequest,
} from "@urbankind/shared";
import { PageHeading } from "@/components/ui";
import { MembershipDecision } from "./membership-controls";
import { MembershipPages } from "./membership-pages";

export function MembershipInboxPage() {
  const { user } = usePlatform();
  const [notice, setNotice] = useState("");
  return (
    <>
      <PageHeading
        icon="community"
        title="Invitations & requests"
        description="Invitations appear for the email you signed in with. Sign in with the invited email if an invitation is missing."
        action={
          <Link className="btn-quiet" href="/you">
            Your activity
          </Link>
        }
      />
      <p role="status" className="fine">
        {notice}
      </p>
      <div className="form-stack">
        <section className="panel form-stack">
          <h2>Invitations</h2>
          <MembershipPages<MembershipInvitation>
            kind="invitations"
            empty="No invitations yet."
            render={(i, reload, disabled) => (
              <article className="membership-row">
                <div>
                  <Link className="text-link" href={`/organisations/${i.slug}`}>
                    {i.organisation}
                  </Link>
                  <p className="fine">
                    {membershipRoleLabel(i.role)} ·{" "}
                    {i.status === "pending"
                      ? `Respond by ${new Date(i.expiresAt).toLocaleDateString()}`
                      : i.status}
                  </p>
                </div>
                {i.status === "pending" ? (
                  <MembershipDecision
                    label={`Respond to ${i.organisation}`}
                    path={`/organisation-invitations/${i.id}/respond`}
                    actions={[
                      { action: "accept", label: "Accept invitation" },
                      { action: "decline", label: "Decline", quiet: true },
                    ]}
                    onSaved={() => {
                      setNotice("Invitation updated.");
                      reload();
                    }}
                    disabled={disabled}
                  />
                ) : i.status === "accepted" &&
                  user?.organisations.some((o) => o.slug === i.slug) ? (
                  <Link className="text-link" href={`/workspace?organisation=${i.slug}`}>
                    View workspace
                  </Link>
                ) : null}
              </article>
            )}
          />
        </section>
        <section className="panel form-stack">
          <h2>Your join requests</h2>
          <MembershipPages<MembershipRequest>
            kind="requests"
            empty="Find an organisation and request to join its team."
            render={(r, reload, disabled) => (
              <article className="membership-row">
                <div>
                  <Link className="text-link" href={`/organisations/${r.slug}`}>
                    {r.organisation}
                  </Link>
                  <p className="fine">
                    {r.status === "pending" ? "Awaiting the owner's decision" : r.status}
                  </p>
                </div>
                {r.status === "pending" ? (
                  <MembershipDecision
                    label={`Withdraw request to ${r.organisation}`}
                    path={`/organisations/${r.slug}/join-requests/${r.id}/respond`}
                    actions={[{ action: "withdraw", label: "Withdraw request", quiet: true }]}
                    onSaved={() => {
                      setNotice("Join request updated.");
                      reload();
                    }}
                    disabled={disabled}
                  />
                ) : null}
              </article>
            )}
          />
        </section>
        <Link className="text-link" href="/organisations">
          Find organisations
        </Link>
      </div>
    </>
  );
}
