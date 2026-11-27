"use client";
import { usePlatform } from "@/components/provider";
import { ActionForm, TextArea, TextField, UploadField } from "@/components/forms";
import type { Mission } from "@/lib/types";
import Link from "next/link";
function localDate(value: string | null) {
  if (!value) return "";
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function MissionManagement({ mission: m }: { mission: Mission }) {
  const { user } = usePlatform();
  const manager = user?.organisations.some(
    (o) => o.slug === m.org.slug && ["owner", "admin"].includes(o.role),
  );
  if (!manager || m.demo || m.status !== "open") return null;
  return (
    <section className="panel form-stack">
      <h2>Manage mission</h2>
      <details>
        <summary>Edit or reschedule</summary>
        <ActionForm
          key={`edit-${m.revision}`}
          path={`/missions/${m.slug}/manage`}
          button="Save mission details"
          encode={(f) => ({
            ...Object.fromEntries(f),
            action: "edit",
            expectedRevision: m.revision,
            goal: Number(f.get("goal")),
            startsAt: new Date(String(f.get("startsAt"))).toISOString(),
          })}
        >
          <TextField
            label="Mission title"
            name="title"
            defaultValue={m.title}
            minLength={8}
            maxLength={120}
          />
          <TextArea
            label="Mission details"
            name="summary"
            defaultValue={m.summary}
            minLength={20}
            maxLength={2000}
          />
          <TextField
            label="Date and time (your local time)"
            name="startsAt"
            type="datetime-local"
            defaultValue={localDate(m.startsAt)}
          />
          <TextField
            label="Volunteer places"
            name="goal"
            type="number"
            defaultValue={m.goal}
            min={Math.max(1, m.volunteers)}
            max={1000}
            step={1}
          />
          <TextArea label="Reason for this update" name="note" minLength={10} maxLength={2000} />
        </ActionForm>
      </details>
      <details>
        <summary>Cancel mission</summary>
        <ActionForm
          path={`/missions/${m.slug}/manage`}
          button="Cancel this mission"
          encode={(f) => ({
            ...Object.fromEntries(f),
            action: "cancel",
            expectedRevision: m.revision,
          })}
        >
          <TextArea
            label="Public cancellation reason"
            name="note"
            minLength={10}
            maxLength={2000}
          />
          <p className="fine">Registered volunteers will receive an in-app notification.</p>
        </ActionForm>
      </details>
      {m.issue ? (
        <Link className="text-link" href={`/issues/${m.issue.slug}#take-action`}>
          Submit completion on the related report
        </Link>
      ) : m.startsAt && Date.parse(m.startsAt) <= Date.now() ? (
        <details>
          <summary>Record mission completion</summary>
          <ActionForm
            path={`/missions/${m.slug}/manage`}
            button="Record completion"
            encode={(f) => ({
              ...Object.fromEntries(f),
              action: "complete",
              expectedRevision: m.revision,
            })}
          >
            <UploadField required label="Completion photo" />
            <TextArea label="What was completed?" name="note" minLength={10} maxLength={2000} />
            <p className="fine">
              This records the organiser’s outcome. It is not an independently verified issue
              resolution.
            </p>
          </ActionForm>
        </details>
      ) : null}
    </section>
  );
}
