import { AlertCircle, RefreshCw } from "lucide-react";
import { RANGES, type Insights } from "@/api/insightsApi";
import KpiStrip from "./KpiStrip";
import TrendChart, { type ChartSeries } from "./TrendChart";
import { NeedsAttention, RecentActivity, RecentInquiries } from "./Panels";
import { useInsights } from "./useInsights";
import "@/styles/dashboard.css";

const time = (d: Date) =>
  d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

function Skeleton() {
  return (
    <div className="dash-skel" aria-hidden="true" data-testid="dash-skeleton">
      <div className="dash-kpis">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="dash-kpi dash-skel-block dash-skel-kpi" />
        ))}
      </div>
      <div className="dash-skel-block dash-skel-chart" />
      <div className="dash-grid2">
        <div className="dash-skel-block dash-skel-panel" />
        <div className="dash-skel-block dash-skel-panel" />
      </div>
    </div>
  );
}

function Body({ data }: { data: Insights }) {
  const { series, recent } = data;
  const main: ChartSeries[] = [];
  if (series.inquiries)
    main.push({
      key: "inq",
      name: "Inquiries",
      unit: ["inquiry", "inquiries"],
      points: series.inquiries,
      colorClass: "dash-c1",
      kind: "bar",
    });
  if (series.replies)
    main.push({
      key: "rep",
      name: "Replies",
      unit: ["reply", "replies"],
      points: series.replies,
      colorClass: "dash-c2",
      kind: main.length ? "line" : "bar",
    });
  return (
    <>
      <KpiStrip data={data} />
      {main.length > 0 && (
        <section className="dash-panel">
          <TrendChart title="Inquiries and replies per day" series={main} />
        </section>
      )}
      {(series.resumeVisitors || series.adminActions) && (
        <div className="dash-grid2">
          {series.resumeVisitors && (
            <section className="dash-panel">
              <TrendChart
                title="Resume visitors per day"
                height={170}
                series={[
                  {
                    key: "rv",
                    name: "Resume visitors",
                    unit: ["visitor", "visitors"],
                    points: series.resumeVisitors,
                    colorClass: "dash-c3",
                    kind: "bar",
                  },
                ]}
              />
            </section>
          )}
          {series.adminActions && (
            <section className="dash-panel">
              <TrendChart
                title="Admin activity per day"
                height={170}
                series={[
                  {
                    key: "aa",
                    name: "Admin actions",
                    unit: ["action", "actions"],
                    points: series.adminActions,
                    colorClass: "dash-c4",
                    kind: "bar",
                  },
                ]}
              />
            </section>
          )}
        </div>
      )}
      <div className="dash-grid2">
        <NeedsAttention data={data} />
        {recent.inquiries && <RecentInquiries items={recent.inquiries} />}
      </div>
      {recent.activity && <RecentActivity items={recent.activity} />}
    </>
  );
}

/** Analytics dashboard body; the shell supplies the title and full-width main. */
export default function Dashboard() {
  const { days, setDays, state, refresh } = useInsights();
  const data = state.status === "ready" ? state.data : state.stale;
  const busy = state.status === "loading";
  return (
    <div className="dash" aria-busy={busy}>
      <div className="dash-toolbar">
        <div className="dash-seg" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              className="dash-seg-btn"
              aria-pressed={days === r}
              onClick={() => setDays(r)}
            >
              {r}d
            </button>
          ))}
        </div>
        <div className="dash-updated">
          <span role="status">
            {state.status === "ready"
              ? `Updated ${time(state.updatedAt)}`
              : busy
                ? "Updating…"
                : ""}
          </span>
          <button
            type="button"
            className="dash-icon-btn"
            onClick={refresh}
            disabled={busy}
            aria-label="Refresh"
          >
            <RefreshCw
              size={16}
              aria-hidden="true"
              className={busy ? "dash-spin" : ""}
            />
          </button>
        </div>
      </div>
      {state.status === "error" && (
        <div role="alert" className="dash-error">
          <AlertCircle size={18} aria-hidden="true" />
          <span>Could not load the dashboard.</span>
          <button type="button" className="dash-link-btn" onClick={refresh}>
            Try again
          </button>
        </div>
      )}
      {!data && busy && <Skeleton />}
      {data && (
        <div className={busy ? "dash-stack dash-stack--busy" : "dash-stack"}>
          <Body data={data} />
        </div>
      )}
    </div>
  );
}
