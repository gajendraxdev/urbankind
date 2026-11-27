"use client";
import Link from "next/link";
import { adoptableStatuses, needsQualifiedAuthority } from "@urbankind/shared";
import { usePlatform } from "@/components/provider";
import { ActionForm, TextArea, UploadField } from "@/components/forms";
import { Select } from "@/components/select";
import { MutationButton } from "@/components/mutation";
import { ContextHelp } from "@/components/context-help";
import type { Issue, Mission } from "@/lib/types";

export function TakeAction({
  issue,
  owns,
  confirmed,
  canVerify,
  missions,
}: {
  issue: Issue;
  owns: boolean;
  confirmed: boolean;
  canVerify: boolean;
  missions: Mission[];
}) {
  const { user, loading } = usePlatform();
  const managers = user?.organisations.filter((o) => ["owner", "admin"].includes(o.role)) ?? [];
  const communityOrgs = managers.filter((o) => o.kind !== "government");
  const authorityOrgs = user?.organisations.filter((o) => o.kind === "government") ?? [];
  const managed = communityOrgs.find((o) => o.slug === issue.org?.slug);
  const restricted = needsQualifiedAuthority(issue.category);
  const open = adoptableStatuses.includes(issue.status);
  const finished = ["verified_resolved", "duplicate", "rejected"].includes(issue.status);
  const upcoming = missions.filter(
    (m) =>
      (!m.demo || m.demoInteractive) &&
      m.status === "open" &&
      !!m.startsAt &&
      Date.parse(m.startsAt) > Date.now(),
  );
  return (
    <section
      className="panel form-stack take-action"
      id="take-action"
      aria-labelledby="take-action-title"
    >
      <div className="heading-title-row">
        <h2 id="take-action-title">Take action</h2>
        <ContextHelp label="About taking action">
          <p>
            Choose an action that fits your role. An organisation or approved authority performs the
            work; an independent community member verifies the result. Reports are not automatically
            sent to a municipality.
          </p>
        </ContextHelp>
      </div>
      {issue.demo ? (
        <>
          {issue.demoInteractive ? (
            <>
              <Link className="btn" href="#discussion">
                Join the discussion
              </Link>
              {upcoming.map((mission) => (
                <Link key={mission.slug} className="btn-quiet" href={`/missions/${mission.slug}`}>
                  Try activity signup
                </Link>
              ))}
              <small className="muted">Demo practice only. No real incident or event.</small>
            </>
          ) : (
            <>
              <p className="muted">This example is read-only.</p>
              <Link className="btn" href="/report">
                Report a real issue
              </Link>
            </>
          )}
        </>
      ) : loading ? (
        <p role="status">Checking available actions…</p>
      ) : !user ? (
        <>
          <p className="muted">Sign in to help with this report.</p>
          <Link
            className="btn"
            href={`/login?next=${encodeURIComponent(`/issues/${issue.slug}#take-action`)}`}
          >
            Sign in to take action
          </Link>
        </>
      ) : (
        <>
          <div className="action-responsibility">
            <span className="fine">Community responsibility</span>
            {issue.org ? (
              <Link className="text-link" href={`/organisations/${issue.org.slug}`}>
                {issue.org.name}
              </Link>
            ) : (
              <strong>
                {restricted
                  ? "Requires a qualified authority"
                  : "No organisation has adopted this yet"}
              </strong>
            )}
          </div>
          {managed ? (
            <Link className="btn-quiet" href={`/workspace?organisation=${managed.slug}`}>
              Manage work & missions
            </Link>
          ) : null}
          {!issue.org && open && !restricted ? (
            communityOrgs.length ? (
              <ActionForm path={`/issues/${issue.slug}/adopt`} button="Adopt this issue">
                <label className="field">
                  Act as
                  <Select name="organisation" aria-label="Organisation taking action">
                    {communityOrgs.map((o) => (
                      <option key={o.slug} value={o.slug}>
                        {o.name}
                      </option>
                    ))}
                  </Select>
                </label>
              </ActionForm>
            ) : (
              <Link className="btn-quiet" href="/organisations/new">
                Register an organisation to organise work
              </Link>
            )
          ) : null}
          {restricted && !finished ? (
            <p className="fine">
              This category needs qualified staff. Volunteer repair is unavailable.
            </p>
          ) : null}
          {authorityOrgs.map((o) => (
            <Link className="btn-quiet" key={o.slug} href={`/workspace?organisation=${o.slug}`}>
              Open {o.name} authority workspace
            </Link>
          ))}
          {managed && ["action_planned", "in_progress", "reopened"].includes(issue.status) ? (
            <ActionForm
              path={`/issues/${issue.slug}/completion`}
              button="Submit completion evidence"
              title="Show the result"
            >
              <input type="hidden" name="organisation" value={managed.slug} />
              <UploadField required label="After photo" />
              <TextArea name="note" label="What changed?" minLength={20} maxLength={2000} />
              <p className="fine">An independent participant must verify the result.</p>
            </ActionForm>
          ) : null}
          {canVerify ? (
            <ActionForm
              path={`/issues/${issue.slug}/verify`}
              title="Check the result"
              button="Verify this resolution"
            >
              <TextArea
                name="note"
                label="What did you independently observe?"
                minLength={10}
                maxLength={1000}
              />
            </ActionForm>
          ) : null}
          {upcoming.map((m) => (
            <Link className="btn-quiet" key={m.slug} href={`/missions/${m.slug}`}>
              Volunteer: {m.title}
            </Link>
          ))}
          {!owns && !finished ? (
            confirmed ? (
              <span className="pill">You confirmed this issue</span>
            ) : (
              <MutationButton path="/issues/confirm" body={{ slug: issue.slug }}>
                Confirm I’ve seen this issue
              </MutationButton>
            )
          ) : null}
          {finished ? (
            <p className="fine">
              {issue.status === "verified_resolved"
                ? "The community has verified this resolution."
                : "This report is closed."}
            </p>
          ) : null}
          <Link className="text-link" href="#discussion">
            Add context or ask a question
          </Link>
        </>
      )}
    </section>
  );
}
