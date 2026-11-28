"use client";
import { useState } from "react";
import Link from "next/link";
import type { OrganisationVerification } from "@urbankind/shared";
import { Icon } from "@/components/icons";
import { ActionForm, TextArea, TextField } from "@/components/forms";
import { workspaceHref } from "@/lib/workspace-navigation";
import { MembershipFeedback, useMembershipResource } from "./membership-controls";

const statusCopy = {
  unverified: {
    title: "Verify your organisation",
    detail: "Confirm your organisation’s identity before enabling fundraising.",
    action: "Complete verification",
  },
  pending: {
    title: "Verification under review",
    detail: "Your identity request is awaiting an administrator’s decision.",
    action: "View status",
  },
  rejected: {
    title: "Verification needs changes",
    detail: "Read the review response, correct your details and resubmit.",
    action: "View feedback",
  },
  verified: {
    title: "Identity verified",
    detail: "Identity reviewed by UrbanKind.",
    action: "View verification",
  },
} as const;

export function VerificationStatusCard({
  slug,
  kind,
  status,
  verified,
  canManage,
}: {
  slug: string;
  kind: string;
  status: string;
  verified: boolean;
  canManage: boolean;
}) {
  const { data } = useMembershipResource<OrganisationVerification>(
    canManage && kind !== "government" ? `/workspace/${slug}/verification` : null,
  );
  const currentStatus = data?.status ?? status;
  const state =
    (data?.verified ?? verified)
      ? "verified"
      : currentStatus === "pending" || currentStatus === "rejected"
        ? currentStatus
        : "unverified";
  const copy = statusCopy[state];
  return (
    <section
      className={`verification-status verification-status-${state}`}
      aria-label="Organisation verification"
    >
      <span className="verification-status-icon">
        <Icon
          name={
            state === "verified"
              ? "check"
              : state === "rejected"
                ? "close"
                : state === "pending"
                  ? "info"
                  : "building"
          }
        />
      </span>
      <div className="verification-status-copy">
        <strong>
          {!canManage && state === "unverified" ? "Organisation not verified" : copy.title}
        </strong>
        {state !== "verified" ? (
          <p>
            {!canManage && state === "unverified"
              ? "Identity review can be requested by the organisation’s owner or manager."
              : kind === "government" && state === "unverified"
                ? "Submit your authority identity and service scope for review."
                : copy.detail}
          </p>
        ) : null}
      </div>
      {canManage ? (
        <Link
          className={state === "verified" ? "text-link" : "btn-quiet btn-small"}
          href={`${workspaceHref(slug, kind === "government" ? "Authority" : "Verification")}#workspace-content`}
        >
          {copy.action}
        </Link>
      ) : null}
    </section>
  );
}

export function OrganisationVerificationPanel({
  slug,
  onSaved,
  active = true,
}: {
  slug: string;
  onSaved: () => void;
  active?: boolean;
}) {
  const [dirty, setDirty] = useState(false);
  const { data, error, loading, reload } = useMembershipResource<OrganisationVerification>(
    `/workspace/${slug}/verification`,
    { active: active && !dirty },
  );
  const [editing, setEditing] = useState(false),
    [conflicted, setConflicted] = useState(false),
    [notice, setNotice] = useState("");
  function reloadStatus() {
    setDirty(false);
    setConflicted(false);
    setEditing(false);
    reload();
  }
  return (
    <div className="form-stack verification-panel" onInputCapture={() => setDirty(true)}>
      <MembershipFeedback error={error} reload={reloadStatus} />
      {notice ? (
        <p role="status" className="banner">
          {notice}
        </p>
      ) : null}
      {!data && !error ? (
        <div className="skeleton" aria-label="Loading verification status" />
      ) : null}
      {data ? (
        <>
          {data.verified ? (
            <section className="panel form-stack">
              <h2>Identity verified</h2>
              <p>UrbanKind has reviewed your organisation’s identity.</p>
              {data.reviewNote ? (
                <p className="verification-review-note">{data.reviewNote}</p>
              ) : null}
              <p className="fine">
                Identity review does not activate payment collection or confirm government
                endorsement.
              </p>
            </section>
          ) : null}
          {data.status === "rejected" ? (
            <section className="panel form-stack">
              <h2>Review response</h2>
              <p className="verification-review-note">
                {data.reviewNote ||
                  "Your previous request was not approved. Review your registration evidence before resubmitting."}
              </p>
            </section>
          ) : null}
          {data.status === "pending" ? (
            <section className="panel form-stack">
              <h2>Awaiting identity review</h2>
              <p>Your request has been submitted. You can return here to check its status.</p>
              <details>
                <summary>Your submitted details</summary>
                <p className="fine">Registration: {data.registrationNumber}</p>
                <p className="verification-review-note">{data.evidenceNote}</p>
              </details>
              <button type="button" className="text-link" onClick={() => setEditing((v) => !v)}>
                {editing ? "Keep current submission" : "Correct submitted details"}
              </button>
            </section>
          ) : null}
          {conflicted ? (
            <div className="banner bad" role="alert">
              <p>Your review status changed. Reload it before submitting again.</p>
              <button type="button" className="text-link" onClick={reloadStatus}>
                Reload verification status
              </button>
            </div>
          ) : null}
          {!data.verified && (data.status !== "pending" || editing) ? (
            <ActionForm
              key={`${slug}:${data.revision}`}
              title={
                data.status === "rejected"
                  ? "Resubmit identity details"
                  : "Request identity verification"
              }
              description="An UrbanKind administrator reviews the registration evidence you provide. Do not include bank or payment details."
              path={`/organisations/${slug}/verification`}
              button={data.status === "pending" ? "Update review request" : "Submit for review"}
              disabled={loading || !!error || conflicted}
              onConflict={() => setConflicted(true)}
              encode={(form) => ({
                registrationNumber: form.get("registrationNumber"),
                note: form.get("note"),
                expectedRevision: data.revision,
              })}
              onSaved={() => {
                setDirty(false);
                setEditing(false);
                setNotice("Your verification request was submitted for review.");
                reload();
                onSaved();
              }}
            >
              <TextField
                name="registrationNumber"
                label="Registration number"
                minLength={4}
                maxLength={120}
                defaultValue={data.registrationNumber}
              />
              <TextArea
                name="note"
                label="Where can your registration be independently verified?"
                placeholder="Provide an official registry link and details an administrator can use to check the organisation."
                minLength={20}
                maxLength={2000}
                defaultValue={data.status === "pending" ? data.evidenceNote : ""}
              />
            </ActionForm>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
