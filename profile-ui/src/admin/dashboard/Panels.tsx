import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import type { Insights } from "@/api/insightsApi";
import { actionWords, relativeTime } from "./metrics";
import { attentionItems } from "./attention";

export function NeedsAttention({ data }: { data: Insights }) {
  const items = attentionItems(data);
  return (
    <section className="dash-panel" aria-labelledby="dash-attn">
      <h2 id="dash-attn" className="dash-h">
        Needs attention
      </h2>
      {items.length === 0 ? (
        <p className="dash-empty">
          <CheckCircle2 size={18} aria-hidden="true" /> All caught up
        </p>
      ) : (
        <ul className="dash-list">
          {items.map((i) => (
            <li key={i.key}>
              <Link to={i.to} className="dash-row dash-row--link">
                <AlertTriangle
                  size={16}
                  aria-hidden="true"
                  className="dash-warn"
                />
                <span>{i.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function RecentInquiries({
  items,
}: {
  items: NonNullable<Insights["recent"]["inquiries"]>;
}) {
  return (
    <section className="dash-panel" aria-labelledby="dash-inq">
      <h2 id="dash-inq" className="dash-h">
        Latest inquiries
      </h2>
      {items.length === 0 ? (
        <p className="dash-empty">No inquiries yet.</p>
      ) : (
        <ul className="dash-list">
          {items.slice(0, 5).map((q) => (
            <li key={q.id}>
              <Link
                to={`/admin/inbox?id=${encodeURIComponent(q.id)}`}
                className="dash-row dash-row--link"
              >
                <span className="dash-grow dash-trunc">{q.name}</span>
                <span className="dash-muted">{relativeTime(q.createdAt)}</span>
                <span
                  className={`dash-chip ${q.replied ? "dash-chip--good" : "dash-chip--warn"}`}
                >
                  {q.replied ? "Replied" : "Not replied"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function RecentActivity({
  items,
}: {
  items: NonNullable<Insights["recent"]["activity"]>;
}) {
  return (
    <section className="dash-panel" aria-labelledby="dash-act">
      <h2 id="dash-act" className="dash-h">
        Recent activity
      </h2>
      {items.length === 0 ? (
        <p className="dash-empty">No activity yet.</p>
      ) : (
        <ul className="dash-list">
          {items.map((a, i) => {
            const denied = a.outcome !== "ok";
            return (
              <li
                key={`${a.at}-${i}`}
                className={`dash-row${denied ? " dash-row--denied" : ""}`}
              >
                <span className="dash-grow">
                  <strong>{a.actorName ?? "Someone"}</strong>{" "}
                  {denied
                    ? `was denied: ${actionWords(a.action)}`
                    : actionWords(a.action)}
                </span>
                {denied && (
                  <span className="dash-chip dash-chip--bad">
                    <ShieldAlert size={14} aria-hidden="true" /> Denied
                  </span>
                )}
                <span className="dash-muted">{relativeTime(a.at)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
