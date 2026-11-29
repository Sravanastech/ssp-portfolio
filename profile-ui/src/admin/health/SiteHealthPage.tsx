import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, TriangleAlert } from "lucide-react";
import { AdminApiError } from "@/api/adminApi";
import { rateVital, type Rating, type VitalName } from "@/lib/telemetry";
import { useAdmin } from "../AdminContext";
import Forbidden from "../Forbidden";
import { formatWhen } from "../format";
import {
  fetchSiteHealth,
  formatVital,
  HEALTH_DAYS,
  type HealthDays,
  type SiteHealth,
} from "./healthApi";
import "@/styles/pages.css";
import "@/styles/admin.css";
import "@/styles/dashboard.css";
import "./health.css";

const LABELS: Record<VitalName, string> = {
  LCP: "Largest content paint",
  INP: "Interaction delay",
  CLS: "Layout shift",
  FCP: "First content paint",
  TTFB: "Server response",
};

const RATING_TEXT: Record<Rating, string> = {
  good: "Good",
  "needs-improvement": "Needs improvement",
  poor: "Poor",
};

function RatingChip({
  name,
  value,
}: {
  name: VitalName;
  value: number | null;
}) {
  if (value === null) return <span className="health-rating">No data yet</span>;
  const rating = rateVital(name, value);
  return (
    <span
      className={`health-rating ${rating === "poor" ? "health-rating--poor" : ""}`}
    >
      {rating === "good" ? (
        <Check size={14} aria-hidden="true" />
      ) : (
        <TriangleAlert size={14} aria-hidden="true" />
      )}
      {RATING_TEXT[rating]}
    </span>
  );
}

function Speed({ data }: { data: SiteHealth }) {
  const total = data.vitals.reduce((n, v) => n + v.samples, 0);
  return (
    <section className="health-section" aria-labelledby="health-speed">
      <h2 id="health-speed">Speed</h2>
      <p className="page-small">
        What real visitors experienced, using the slowest quarter of visits
        (p75) so one lucky fast load does not hide a problem.
      </p>
      {total === 0 ? (
        <p className="ops-empty">
          No speed reports in this period yet. They arrive as people visit.
        </p>
      ) : (
        <div
          className="ops-table-wrap"
          role="region"
          aria-label="Speed table, scrollable"
          tabIndex={0}
        >
          <table className="ops-table admin-table">
            <caption className="sr-only">Speed by measure</caption>
            <thead>
              <tr>
                <th scope="col">Measure</th>
                <th scope="col">p75</th>
                <th scope="col">Rating</th>
                <th scope="col">Samples</th>
                <th scope="col">Top pages</th>
              </tr>
            </thead>
            <tbody>
              {data.vitals.map((v) => (
                <tr key={v.name}>
                  <th scope="row">
                    {LABELS[v.name] ?? v.name}{" "}
                    <span className="admin-mono">({v.name})</span>
                  </th>
                  <td className="health-num">
                    {v.p75 === null ? "—" : formatVital(v.name, v.p75)}
                  </td>
                  <td>
                    <RatingChip name={v.name} value={v.p75} />
                  </td>
                  <td className="health-num">{v.samples}</td>
                  <td>
                    {v.byPath.length === 0 ? (
                      "—"
                    ) : (
                      <details className="health-pages">
                        <summary>{v.byPath.length} pages</summary>
                        <ul>
                          {v.byPath.map((p) => (
                            <li key={p.path} className="admin-wrap">
                              <span className="admin-mono">{p.path}</span>
                              {": "}
                              {p.p75 === null
                                ? "—"
                                : formatVital(v.name, p.p75)}{" "}
                              ({p.samples} samples)
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function BrowserErrors({ data }: { data: SiteHealth }) {
  return (
    <section className="health-section" aria-labelledby="health-browser">
      <h2 id="health-browser">Browser errors</h2>
      {data.clientErrors.length === 0 ? (
        <p className="ops-empty">No browser errors in this period.</p>
      ) : (
        <div
          className="ops-table-wrap"
          role="region"
          aria-label="Browser errors table, scrollable"
          tabIndex={0}
        >
          <table className="ops-table admin-table">
            <caption className="sr-only">Browser errors by count</caption>
            <thead>
              <tr>
                <th scope="col">Error</th>
                <th scope="col">Page</th>
                <th scope="col">Release</th>
                <th scope="col">Times</th>
                <th scope="col">Last seen</th>
              </tr>
            </thead>
            <tbody>
              {data.clientErrors.map((e) => (
                <tr key={`${e.fingerprint}:${e.path}:${e.release}`}>
                  <td className="admin-wrap">
                    {e.message}
                    {e.source && (
                      <>
                        <br />
                        <span className="admin-mono">{e.source}</span>
                      </>
                    )}
                  </td>
                  <td className="admin-mono admin-wrap">{e.path ?? "—"}</td>
                  <td className="admin-mono">{e.release ?? "—"}</td>
                  <td className="health-num">{e.count}</td>
                  <td>
                    <time className="admin-mono" dateTime={e.lastSeen}>
                      {formatWhen(e.lastSeen)}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ServerErrors({ data }: { data: SiteHealth }) {
  return (
    <section className="health-section" aria-labelledby="health-server">
      <h2 id="health-server">Server errors</h2>
      {data.serverErrors.length === 0 ? (
        <p className="ops-empty">No server errors in this period.</p>
      ) : (
        <div
          className="ops-table-wrap"
          role="region"
          aria-label="Server errors table, scrollable"
          tabIndex={0}
        >
          <table className="ops-table admin-table">
            <caption className="sr-only">Server errors by count</caption>
            <thead>
              <tr>
                <th scope="col">Error</th>
                <th scope="col">Request</th>
                <th scope="col">Times</th>
                <th scope="col">Last seen</th>
              </tr>
            </thead>
            <tbody>
              {data.serverErrors.map((e) => (
                <tr key={`${e.name}:${e.path}`}>
                  <td className="admin-mono admin-wrap">{e.name}</td>
                  <td className="admin-mono admin-wrap">{e.path ?? "—"}</td>
                  <td className="health-num">{e.count}</td>
                  <td>
                    <time className="admin-mono" dateTime={e.lastSeen}>
                      {formatWhen(e.lastSeen)}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Body({ getToken }: { getToken: () => Promise<string> }) {
  const [days, setDays] = useState<HealthDays>(7);
  const [data, setData] = useState<SiteHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    setError("");
    try {
      const next = await fetchSiteHealth(await getToken(), days);
      if (mine === seq.current) setData(next);
    } catch (cause) {
      if (mine === seq.current)
        setError(
          cause instanceof AdminApiError
            ? cause.message
            : "Could not load site health. Please retry.",
        );
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [getToken, days]);

  useEffect(() => {
    void load();
    return () => {
      seq.current += 1;
    };
  }, [load]);

  return (
    <div className="admin-section" aria-busy={loading}>
      <div className="health-toolbar">
        <p className="page-small">
          Anonymous reports from visitors' browsers and the server. Nothing
          personal is stored.
        </p>
        <div className="dash-seg" role="group" aria-label="Time period">
          {HEALTH_DAYS.map((d) => (
            <button
              key={d}
              type="button"
              className="dash-seg-btn"
              aria-pressed={days === d}
              onClick={() => setDays(d)}
            >
              {d} days
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <p role="status" className="ops-loading">
          <Loader2 className="ops-spinner" size={18} aria-hidden="true" />
          Loading site health…
        </p>
      )}
      {error && (
        <div role="alert" className="page-notice page-notice--error">
          <AlertCircle size={20} aria-hidden="true" />
          <span>{error}</span>
          <button
            type="button"
            className="studio-button-secondary studio-button--sm"
            onClick={() => void load()}
          >
            Try again
          </button>
        </div>
      )}
      {data && !error && (
        <>
          <Speed data={data} />
          <BrowserErrors data={data} />
          <ServerErrors data={data} />
        </>
      )}
    </div>
  );
}

export default function SiteHealthPage() {
  const { me, getToken } = useAdmin();
  if (!me.permissions.includes("audit.read")) return <Forbidden />;
  return <Body getToken={getToken} />;
}
