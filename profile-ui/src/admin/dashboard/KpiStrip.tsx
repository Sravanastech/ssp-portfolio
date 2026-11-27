import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Loader2,
  Minus,
  XCircle,
} from "lucide-react";
import type { Insights, Period } from "@/api/insightsApi";
import Sparkline from "./Sparkline";
import {
  computeDelta,
  counts,
  deltaText,
  deltaTone,
  formatHours,
  relativeTime,
} from "./metrics";

const nf = (n: number) => n.toLocaleString();

function DeltaBadge({
  period,
  goodWhen,
}: {
  period: Period;
  goodWhen: "up" | "down" | "neutral";
}) {
  const d = computeDelta(period.current, period.previous);
  const tone = deltaTone(d, goodWhen);
  const Icon = d.dir === "up" ? ArrowUp : d.dir === "down" ? ArrowDown : Minus;
  return (
    <span className={`dash-delta dash-delta--${tone}`}>
      <Icon size={14} aria-hidden="true" />
      <span>{deltaText(d)}</span>
      <span className="dash-sr"> versus the previous period</span>
    </span>
  );
}

function Kpi({
  id,
  label,
  value,
  sub,
  to,
  spark,
  sparkClass,
}: {
  id: string;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  to?: string;
  spark?: number[];
  sparkClass?: string;
}) {
  const body = (
    <>
      <span className="dash-kpi-label">{label}</span>
      <span className="dash-kpi-value">{value}</span>
      <span className="dash-kpi-sub">{sub}</span>
      {spark && <Sparkline values={spark} className={sparkClass} />}
    </>
  );
  return (
    <li className="dash-kpi" data-kpi={id}>
      {to ? (
        <Link className="dash-kpi-link" to={to}>
          {body}
        </Link>
      ) : (
        <div className="dash-kpi-link">{body}</div>
      )}
    </li>
  );
}

function ReleaseChip({
  release,
}: {
  release: NonNullable<Insights["kpis"]["lastRelease"]>;
}) {
  const s = release.status.toLowerCase();
  const tone = s === "live" ? "good" : s === "failed" ? "bad" : "warn";
  const Icon =
    tone === "good" ? CheckCircle2 : tone === "bad" ? XCircle : Loader2;
  return (
    <span className={`dash-chip dash-chip--${tone}`}>
      <Icon size={14} aria-hidden="true" />
      Last release: {s}
      {release.finishedAt ? ` · ${relativeTime(release.finishedAt)}` : ""}
    </span>
  );
}

/** Only KPIs whose fields exist in the response render (permission-filtered server side). */
export default function KpiStrip({ data }: { data: Insights }) {
  const { kpis, series } = data;
  const items: ReactNode[] = [];
  if (kpis.openInquiries !== undefined)
    items.push(
      <Kpi
        key="open"
        id="open"
        label="Open inquiries"
        value={nf(kpis.openInquiries)}
        to="/admin/inbox"
        sub="Waiting in the inbox"
      />,
    );
  if (kpis.inquiries)
    items.push(
      <Kpi
        key="inq"
        id="inquiries"
        label="Inquiries"
        value={nf(kpis.inquiries.current)}
        sub={<DeltaBadge period={kpis.inquiries} goodWhen="neutral" />}
        spark={counts(series.inquiries)}
        sparkClass="dash-c1"
      />,
    );
  if (kpis.replies)
    items.push(
      <Kpi
        key="rep"
        id="replies"
        label="Replies"
        value={nf(kpis.replies.current)}
        sub={
          kpis.medianReplyHours != null
            ? `Median reply ${formatHours(kpis.medianReplyHours)}`
            : "No replies yet"
        }
        spark={counts(series.replies)}
        sparkClass="dash-c2"
      />,
    );
  if (kpis.resumeVisitors)
    items.push(
      <Kpi
        key="res"
        id="resume"
        label="Resume visitors"
        value={nf(kpis.resumeVisitors.current)}
        sub={<DeltaBadge period={kpis.resumeVisitors} goodWhen="up" />}
        to="/admin/people"
        spark={counts(series.resumeVisitors)}
        sparkClass="dash-c3"
      />,
    );
  if (kpis.pendingChanges !== undefined)
    items.push(
      <Kpi
        key="pend"
        id="pending"
        label="Changes not live"
        value={nf(kpis.pendingChanges)}
        to="/admin/content"
        sub={
          kpis.lastRelease ? (
            <ReleaseChip release={kpis.lastRelease} />
          ) : (
            "No releases yet"
          )
        }
      />,
    );
  if (kpis.deniedEvents)
    items.push(
      <Kpi
        key="den"
        id="denied"
        label="Denied attempts"
        value={nf(kpis.deniedEvents.current)}
        to="/admin/settings/audit"
        sub={<DeltaBadge period={kpis.deniedEvents} goodWhen="down" />}
      />,
    );
  if (items.length === 0) return null;
  return (
    <ul className="dash-kpis" aria-label="Key numbers">
      {items}
    </ul>
  );
}
