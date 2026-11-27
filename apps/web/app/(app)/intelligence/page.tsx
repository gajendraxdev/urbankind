import { EmptyState, PageHeading } from "@/components/ui";
import { api } from "@/lib/server-api";
import type { HomePayload } from "@/lib/types";
import { categoryLabels, statusLabels, type Category, type Status } from "@urbankind/shared";
import { CategoryIcon, ModuleIcon } from "@/components/civic-icons";
import { cookies } from "next/headers";
type Entry = { label: string; count: number };
type Insights = {
  city: string;
  category: Entry[];
  status: Entry[];
  neighbourhood: Entry[];
  trend: Entry[];
};
export default async function Intelligence() {
  if (!(await cookies()).has("uk_city"))
    return (
      <>
        <PageHeading
          module="pulse"
          eyebrow="COMMUNITY INSIGHTS"
          title="Every observation adds to the picture."
          description="Choose a community from the location picker to see its published reporting patterns and verified progress."
        />
        <EmptyState
          title="Start with a place you care about."
          description="Insights describe activity in a chosen community. You can also browse reports across all communities without choosing a location."
          href="/explore?scope=everywhere"
          label="Explore reports"
        />
      </>
    );
  const [home, data] = await Promise.all([api<HomePayload>("/home"), api<Insights>("/insights")]);
  return (
    <>
      <PageHeading
        module="pulse"
        eyebrow={`${data.city.toUpperCase()} · CITY INSIGHTS`}
        title="A clearer picture of your city."
        description="Patterns in what your community has shared. Demo activity is excluded from every chart and total."
      />
      <div className="impact-section-label" id="verified-impact">
        <ModuleIcon module="impact" />
        <div>
          <strong>CityImpact</strong>
          <p className="muted">Community activity and verified change</p>
        </div>
      </div>
      {Object.values(home.stats).some((n) => n > 0) ? (
        <div className="stat-cards">
          <div>
            <span className="stat-top">Reports shared</span>
            <strong>{home.stats.issues}</strong>
          </div>
          <div>
            <span className="stat-top">Verified resolutions</span>
            <strong>{home.stats.resolved}</strong>
          </div>
          <div>
            <span className="stat-top">Volunteer registrations</span>
            <strong>{home.stats.volunteers}</strong>
          </div>
          <div>
            <span className="stat-top">Verified organisations</span>
            <strong>{home.stats.organisations}</strong>
          </div>
        </div>
      ) : null}
      {!home.stats.issues ? (
        <EmptyState
          icon="chart"
          title="Every report adds to the picture."
          description="There are no real reports in this view yet. Once your community starts sharing, patterns will appear here."
          href="/report"
          label="Share a report"
        />
      ) : (
        <div className="grid-2">
          <Bars
            title="What needs attention"
            entries={data.category.map((e) => ({
              ...e,
              category: e.label,
              label: categoryLabels[e.label as Category] ?? e.label,
            }))}
          />
          <Bars
            title="Progress across the city"
            entries={data.status.map((e) => ({
              ...e,
              label: statusLabels[e.label as Status] ?? e.label,
            }))}
          />
          <Bars title="Neighbourhood activity" entries={data.neighbourhood} />
          <Bars title="Reports over time" entries={[...data.trend].reverse()} />
        </div>
      )}
      <p className="fine" style={{ marginTop: 25 }}>
        These insights describe community reporting, not a complete survey of city conditions. More
        reports in an area can reflect greater participation rather than worse conditions.
      </p>
    </>
  );
}
function Bars({ title, entries }: { title: string; entries: (Entry & { category?: string })[] }) {
  const max = Math.max(1, ...entries.map((e) => e.count));
  return (
    <section className="panel">
      <h2>{title}</h2>
      <div style={{ marginTop: 25 }}>
        {entries.map((e) => (
          <div className="bar-row" key={e.label}>
            <span className="category-label">
              {e.category ? <CategoryIcon category={e.category} /> : null}
              {e.label}
            </span>
            <span className="meter">
              <span style={{ width: `${(e.count / max) * 100}%` }} />
            </span>
            <strong>{e.count}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}
