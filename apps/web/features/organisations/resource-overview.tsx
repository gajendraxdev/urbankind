"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ActionForm, TextArea } from "@/components/forms";
type Data = {
  requests: {
    id: number;
    title: string;
    quantity: number;
    unit: string;
    status: string;
    revision: number;
  }[];
  pledges: {
    request_id: number;
    quantity: number;
    note: string;
    status: string;
    revision: number;
    display_name: string;
    member: string;
  }[];
};
export function ResourceOverview({ slug }: { slug: string }) {
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setError("");
    api<Data>(`/workspace/${slug}/resources`, { signal: c.signal })
      .then((d) => {
        if (!c.signal.aborted) setData(d);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [slug, version]);
  const reload = () => setVersion((v) => v + 1);
  return (
    <div className="form-stack">
      {error ? (
        <p className="banner bad" role="alert">
          {error}{" "}
          <button className="text-link" onClick={reload}>
            Reload requests
          </button>
        </p>
      ) : null}
      {data?.requests.map((r) => (
        <section className="panel form-stack" key={`${r.id}-${r.revision}`}>
          <h2>{r.title}</h2>
          <span className="pill">{r.status}</span>
          <p className="fine">
            Requested: {r.quantity} {r.unit}
          </p>
          {data.pledges
            .filter((p) => p.request_id === r.id)
            .map((p) => (
              <div key={`${p.member}-${p.revision}`}>
                <div className="settings-row">
                  <strong>
                    {p.display_name}: {p.quantity} {r.unit}
                  </strong>
                  <span className="pill">{p.status}</span>
                </div>
                <p>{p.note}</p>
                {p.status === "pledged" ? (
                  <details>
                    <summary>Confirm delivery</summary>
                    <ActionForm
                      path={`/resource-requests/${r.id}/manage`}
                      button="Confirm received"
                      onSaved={reload}
                      encode={(f) => ({
                        ...Object.fromEntries(f),
                        action: "deliver",
                        member: p.member,
                        expectedRevision: p.revision,
                      })}
                    >
                      <TextArea
                        label="What was received or completed?"
                        name="note"
                        minLength={10}
                        maxLength={1000}
                      />
                    </ActionForm>
                  </details>
                ) : null}
              </div>
            ))}
          <details>
            <summary>{r.status === "open" ? "Close request" : "Reopen request"}</summary>
            <ActionForm
              path={`/resource-requests/${r.id}/manage`}
              button={r.status === "open" ? "Close request" : "Reopen request"}
              onSaved={reload}
              encode={(f) => ({
                ...Object.fromEntries(f),
                action: r.status === "open" ? "close" : "reopen",
                expectedRevision: r.revision,
              })}
            >
              <TextArea
                label="Reason for this change"
                name="note"
                minLength={10}
                maxLength={1000}
              />
            </ActionForm>
          </details>
        </section>
      ))}
      {data && !data.requests.length ? (
        <p className="muted">Published resource requests will appear here.</p>
      ) : null}
    </div>
  );
}
