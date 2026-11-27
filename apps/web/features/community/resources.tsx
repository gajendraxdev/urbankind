"use client";
import { ActionForm, TextArea, TextField } from "@/components/forms";
import { Icon } from "@/components/icons";
import Link from "next/link";
import { usePlatform } from "@/components/provider";
export type ResourceRequest = {
  id: number;
  title: string;
  description: string;
  kind: string;
  quantity: number;
  unit: string;
  pledged: number;
  org_slug: string;
  org_name: string;
  demo?: boolean;
  status?: string;
  viewer_pledge?: { quantity: number; note: string; status: string; revision: number } | null;
};
export function ResourceCard({ request: r }: { request: ResourceRequest }) {
  const { user } = usePlatform();
  const pledge = r.viewer_pledge;
  const remaining = r.quantity - r.pledged;
  return (
    <article className="panel form-stack">
      <span className="feature-icon">
        <Icon name={r.kind === "skills" ? "spark" : "heart"} />
      </span>
      <div>
        <p className="kicker">{r.kind === "skills" ? "GIVE YOUR SKILLS" : "GIVE WHAT YOU CAN"}</p>
        <h2>{r.title}</h2>
      </div>
      <p className="muted">{r.description}</p>
      <Link className="text-link" href={`/organisations/${r.org_slug}`}>
        {r.org_name}
      </Link>
      <div className="progress-row">
        <span>
          {r.pledged} {r.unit} pledged
        </span>
        <strong>{remaining} still needed</strong>
      </div>
      {r.demo ? (
        <p className="banner">Demo request · No real materials or skills are being requested.</p>
      ) : !user ? (
        <Link className="btn-quiet" href="/login?next=%2Fsupport">
          Sign in to make a pledge
        </Link>
      ) : pledge && pledge.status !== "withdrawn" ? (
        <div className="form-stack">
          <p className="banner">
            Your pledge: {pledge.quantity} {r.unit}.{" "}
            {pledge.status === "delivered"
              ? "Delivery confirmed by the organiser."
              : "Awaiting delivery."}
          </p>
          {pledge.status === "pledged" ? (
            <>
              {r.status !== "closed" ? (
                <details>
                  <summary>Update my pledge</summary>
                  <ActionForm
                    key={pledge.revision}
                    path={`/resource-requests/${r.id}/pledge`}
                    method="PATCH"
                    button="Update pledge"
                    encode={(f) => ({
                      ...Object.fromEntries(f),
                      action: "amend",
                      quantity: Number(f.get("quantity")),
                      expectedRevision: pledge.revision,
                    })}
                  >
                    <TextField
                      label={`Quantity (${r.unit})`}
                      name="quantity"
                      type="number"
                      min={1}
                      max={remaining + pledge.quantity}
                      step={1}
                      defaultValue={pledge.quantity}
                    />
                    <TextArea
                      label="How will you help?"
                      name="note"
                      minLength={10}
                      maxLength={1000}
                      defaultValue={pledge.note}
                    />
                  </ActionForm>
                </details>
              ) : null}
              <details>
                <summary>Withdraw pledge</summary>
                <ActionForm
                  path={`/resource-requests/${r.id}/pledge`}
                  method="PATCH"
                  button="Withdraw my pledge"
                  encode={() => ({ action: "withdraw", expectedRevision: pledge.revision })}
                >
                  <label className="check-row">
                    <input type="checkbox" required />I can no longer fulfil this pledge.
                  </label>
                </ActionForm>
              </details>
            </>
          ) : null}
        </div>
      ) : r.status === "closed" ? (
        <span className="pill">Request closed</span>
      ) : remaining > 0 ? (
        <ActionForm
          path={`/resource-requests/${r.id}/pledge`}
          button="Make a pledge"
          encode={(f) => ({ ...Object.fromEntries(f), quantity: Number(f.get("quantity")) })}
        >
          <TextField
            name="quantity"
            label={`How many ${r.unit} can you offer?`}
            type="number"
            defaultValue={1}
            min={1}
            max={Math.min(remaining, 10000)}
            step={1}
          />
          <TextArea
            name="note"
            label="How would you like to help?"
            minLength={10}
            maxLength={1000}
          />
          <p className="fine">
            A pledge is a commitment to help. Arrange the details with the organiser; do not share
            private contact information publicly.
          </p>
        </ActionForm>
      ) : (
        <span className="pill">Fully pledged · Delivery not yet confirmed</span>
      )}
    </article>
  );
}
