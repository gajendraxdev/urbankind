"use client";
import { ActionForm, TextArea, TextField } from "@/components/forms";
import { Icon } from "@/components/icons";
import Link from "next/link";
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
};
export function ResourceCard({ request: r }: { request: ResourceRequest }) {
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
