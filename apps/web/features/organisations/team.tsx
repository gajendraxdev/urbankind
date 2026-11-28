"use client";
import { InputControl } from "@/components/form-validation";
import { useEffect, useState } from "react";
import { usePlatform } from "@/components/provider";
import { api } from "@/lib/api";
import { ActionForm } from "@/components/forms";
type Team = {
  revision: number;
  members: { id: string; display_name: string; role: string }[];
  volunteers: { display_name: string; title: string }[];
};
export function TeamManagement({ slug }: { slug: string }) {
  const { user, refresh } = usePlatform();
  const [data, setData] = useState<Team | null>(null),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0);
  const [conflicted, setConflicted] = useState(false);
  const owner = user?.organisations.find((o) => o.slug === slug)?.role === "owner";
  useEffect(() => {
    const c = new AbortController();
    setError("");
    api<Team>(`/workspace/${slug}/team`, { signal: c.signal })
      .then((d) => {
        if (!c.signal.aborted) setData(d);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [slug, version]);
  async function reload() {
    await refresh();
    setConflicted(false);
    setVersion((v) => v + 1);
  }
  return (
    <div className="form-stack">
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
          <button className="text-link" onClick={() => setVersion((v) => v + 1)}>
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
                  <span className="pill">{m.role}</span>
                </div>
                {m.role !== "owner" && (owner || m.id === user?.profile.publicId) ? (
                  <details>
                    <summary>{owner ? "Manage access" : "Leave this team"}</summary>
                    <ActionForm
                      path={`/organisations/${slug}/team`}
                      button={owner ? "Remove from team" : "Leave team"}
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
