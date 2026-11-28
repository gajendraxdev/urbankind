"use client";
import Link from "next/link";
import type { OrganisationMembership } from "@urbankind/shared";
import { usePlatform } from "@/components/provider";
import { ActionForm, TextArea } from "@/components/forms";
import {
  MembershipDecision,
  MembershipFeedback,
  useMembershipResource,
} from "./membership-controls";

export function JoinOrganisation({ slug }: { slug: string }) {
  const { user, loading: accountLoading } = usePlatform();
  const { data, error, loading, reload } = useMembershipResource<OrganisationMembership>(
    user ? `/organisations/${slug}/membership` : null,
  );
  if (accountLoading) return null;
  if (!user)
    return (
      <Link className="btn" href={`/login?next=${encodeURIComponent(`/organisations/${slug}`)}`}>
        Request to join
      </Link>
    );
  if (error) return <MembershipFeedback error={error} reload={reload} />;
  if (!data)
    return (
      <p role="status" className="fine">
        Checking team membership…
      </p>
    );
  if (data.member)
    return (
      <Link className="btn" href={`/workspace?organisation=${slug}`}>
        Open workspace
      </Link>
    );
  if (data.invitation)
    return (
      <Link className="btn" href="/you/memberships">
        Respond to invitation
      </Link>
    );
  if (data.request)
    return (
      <div className="form-stack">
        <p className="fine" role="status">
          Join request pending
        </p>
        <MembershipDecision
          label="Withdraw join request"
          path={`/organisations/${slug}/join-requests/${data.request.id}/respond`}
          actions={[{ action: "withdraw", label: "Withdraw request", quiet: true }]}
          onSaved={reload}
          disabled={loading}
        />
      </div>
    );
  return (
    <details className="membership-join">
      <summary className="btn">Request to join</summary>
      <ActionForm
        ariaLabel="Request to join this organisation"
        path={`/organisations/${slug}/join-requests`}
        button="Send join request"
        onSaved={reload}
        disabled={loading}
      >
        <p className="fine">The owner reviews requests for member access.</p>
        <TextArea
          name="message"
          label="A short introduction (optional)"
          required={false}
          maxLength={500}
        />
      </ActionForm>
    </details>
  );
}
