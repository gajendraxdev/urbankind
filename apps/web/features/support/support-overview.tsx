import Link from "next/link";
import { Heart } from "lucide-react";
import type { SupportTarget } from "@urbankind/shared";
import { rupee } from "@/lib/format";
import { DonationStart } from "./donation-start";
import { supportSourceHref } from "./support-model";

export function SupportOverview({
  target,
  initialAmount,
}: {
  target: SupportTarget;
  initialAmount?: number;
}) {
  const progress = target.target ? Math.min(target.target, target.mockTotal) : 0;
  return (
    <div className="support-page">
      <Link className="text-link" href={supportSourceHref(target.kind, target.slug)}>
        Back to {target.kind === "mission" ? "event" : target.kind}
      </Link>
      <header className="support-page-heading">
        <span className="support-heart">
          <Heart size={27} aria-hidden="true" />
        </span>
        <div>
          <p className="kicker">SUPPORT THEIR WORK</p>
          <h1>{target.title}</h1>
          <p>{target.summary}</p>
        </div>
      </header>
      <div className="support-layout">
        <div className="form-stack">
          <section className="panel form-stack">
            <div className="settings-row">
              <h2>
                {target.kind === "organisation"
                  ? "Support the organisation"
                  : "Support this purpose"}
              </h2>
              <span className="pill">Test mode</span>
            </div>
            <Link className="text-link" href={`/organisations/${target.organisation.slug}`}>
              {target.organisation.name}
            </Link>
            <dl className="support-totals">
              <div>
                <dt>Test contributions recorded</dt>
                <dd>{rupee(target.mockTotal)}</dd>
              </div>
              {target.target !== null ? (
                <div>
                  <dt>Budget target</dt>
                  <dd>{rupee(target.target)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Real funds collected</dt>
                <dd>{rupee(target.realTotal)}</dd>
              </div>
            </dl>
            {target.target ? (
              <div
                className="meter"
                role="progressbar"
                aria-label="Simulated campaign funding"
                aria-valuemin={0}
                aria-valuemax={target.target}
                aria-valuenow={progress}
              >
                <span
                  style={{ width: `${Math.min(100, (target.mockTotal / target.target) * 100)}%` }}
                />
              </div>
            ) : (
              <p className="fine">
                {target.kind === "mission"
                  ? "Support recorded for this event."
                  : "General support for the organisation’s ongoing work."}
              </p>
            )}
          </section>
          {target.budget.length ? (
            <section className="panel">
              <h2>Where support would go</h2>
              <div className="table-scroll">
                <table className="sheet">
                  <thead>
                    <tr>
                      <th>Budget item</th>
                      <th>Estimated cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {target.budget.map((item, index) => (
                      <tr key={`${item.label}-${index}`}>
                        <td>{item.label}</td>
                        <td>{rupee(item.estimate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
          <p className="fine support-test-note">
            This checkout records test contributions only. It does not collect money, transfer funds
            or issue tax receipts.
          </p>
        </div>
        <DonationStart target={target} initialAmount={initialAmount} />
      </div>
    </div>
  );
}
