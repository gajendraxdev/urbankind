import { GiftForm } from "@/components/actions";
import { PageHeading } from "@/components/ui";
import { rupee, when } from "@/lib/format";
import { api } from "@/lib/server-api";
import Link from "next/link";
type Campaign = {
  slug: string;
  title: string;
  summary: string;
  target: number;
  raised: number;
  simulated: boolean;
  demo?: boolean;
  mission: { slug: string; title: string };
  org: { slug: string; name: string };
  items: { label: string; estimate: number }[];
  gifts: { name: string; amount: number; at: string | null }[];
};
export default async function CampaignPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { campaign: c, viewer } = await api<{
    campaign: Campaign;
    viewer: { contributed: boolean };
  }>(`/campaigns/${slug}`);
  return (
    <>
      <PageHeading
        module="give"
        eyebrow="SUPPORT A SPECIFIC CHANGE"
        title={c.title}
        description={c.summary}
      />
      <div className="detail-columns">
        <div className="detail">
          <div className="panel">
            <p className="kicker">DEMONSTRATION FUNDRAISING</p>
            <p className="amount">{rupee(c.raised)}</p>
            <p className="muted">of {rupee(c.target)} · Simulated contributions</p>
            <div className="meter">
              <span style={{ width: `${Math.min(100, (c.raised / c.target) * 100)}%` }} />
            </div>
            <p className="banner">
              No real money is collected. These figures are a demonstration of transparent community
              support.
            </p>
          </div>
          <section className="panel">
            <h2>Where support would go.</h2>
            <p className="section-subtitle">The organiser’s estimated budget, item by item.</p>
            <div className="table-scroll" style={{ marginTop: 20 }}>
              <table className="sheet">
                <thead>
                  <tr>
                    <th>Budget item</th>
                    <th>Estimated cost</th>
                  </tr>
                </thead>
                <tbody>
                  {c.items.map((i) => (
                    <tr key={i.label}>
                      <td>{i.label}</td>
                      <td>{rupee(i.estimate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel">
            <h2>The people behind the purpose.</h2>
            <Link className="text-link" href={`/organisations/${c.org.slug}`}>
              {c.org.name}
            </Link>
            <p>
              <Link className="text-link" href={`/missions/${c.mission.slug}`}>
                {c.mission.title}
              </Link>
            </p>
          </section>
          {c.gifts.length ? (
            <section className="panel">
              <h2>Community support</h2>
              {c.gifts.map((g, i) => (
                <div className="settings-row" key={i}>
                  <div>
                    <strong>{g.name}</strong>
                    <p>{when(g.at)}</p>
                  </div>
                  <span className="pill">{rupee(g.amount)} · Simulated</span>
                </div>
              ))}
            </section>
          ) : null}
        </div>
        <aside className="panel">
          {c.demo ? (
            <>
              <h2>Demo contribution ledger</h2>
              <p className="muted">
                These gifts are fictional examples. No real money is collected or transferred.
              </p>
            </>
          ) : viewer.contributed ? (
            <>
              <h2>Thank you for your support.</h2>
              <p className="section-subtitle">
                Your demonstration contribution is already recorded for this campaign.
              </p>
            </>
          ) : (
            <GiftForm slug={c.slug} />
          )}
        </aside>
      </div>
    </>
  );
}
