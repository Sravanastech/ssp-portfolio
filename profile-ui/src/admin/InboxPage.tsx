import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { adminFetch, type InquiryRow } from "@/api/adminApi";
import { useAdmin } from "./AdminContext";
import Forbidden from "./Forbidden";
import InquiryDetail from "./InquiryDetail";
import { formatWhen } from "./format";
import "@/styles/pages.css";
import "@/styles/admin.css";

const PAGE_SIZE = 25;
/** A deep link (?id=) searches at most this many rows before giving up. */
const DEEP_LINK_MAX_ROWS = 200;
type Tab = "open" | "replied" | "archived";
const TABS: { id: Tab; label: string }[] = [
  { id: "open", label: "Open" },
  { id: "replied", label: "Replied" },
  { id: "archived", label: "Archived" },
];

function inTab(row: InquiryRow, tab: Tab): boolean {
  if (tab === "archived") return row.archived;
  if (row.archived) return false;
  return tab === "replied" ? row.replied_at !== null : row.replied_at === null;
}

function tabOf(row: InquiryRow): Tab {
  return row.archived ? "archived" : row.replied_at ? "replied" : "open";
}

function InboxBody() {
  const { me, getToken, refreshSummary } = useAdmin();
  const canReply = me.permissions.includes("inquiries.reply");
  const [items, setItems] = useState<InquiryRow[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  // The page a failed request was for, so "Try again" never re-appends an earlier page.
  const failedPage = useRef(0);
  // /admin/inbox?id=<uuid> (dashboard links): open that inquiry once it is loaded.
  const deepId = useRef(new URLSearchParams(window.location.search).get("id"));
  const [tab, setTab] = useState<Tab>("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(
    async (next: number) => {
      setLoading(true);
      setError(false);
      try {
        const token = await getToken();
        const rows = await adminFetch<InquiryRow[]>(
          token,
          `/inquiries?page=${next}`,
        );
        setItems((prev) => {
          if (next === 0) return rows;
          const seen = new Set(prev.map((r) => r.id));
          return [...prev, ...rows.filter((r) => !seen.has(r.id))];
        });
        setPage(next);
        setHasMore(rows.length >= PAGE_SIZE);
      } catch {
        failedPage.current = next;
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [getToken],
  );

  useEffect(() => {
    void load(0);
  }, [load]);

  useEffect(() => {
    const id = deepId.current;
    if (!id || loading || error) return;
    const found = items.find((i) => i.id === id);
    if (found) {
      deepId.current = null;
      setTab(tabOf(found));
      setSelectedId(found.id);
    } else if (hasMore && items.length < DEEP_LINK_MAX_ROWS) {
      void load(page + 1);
    } else {
      deepId.current = null;
    }
  }, [items, loading, error, hasMore, page, load]);

  const visible = items.filter((i) => inTab(i, tab));
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const count = (t: Tab) => items.filter((i) => inTab(i, t)).length;

  function markReplied(id: string) {
    setItems((prev) =>
      prev.map((i) =>
        i.id === id
          ? {
              ...i,
              replied_at: new Date().toISOString(),
              reply_count: i.reply_count + 1,
            }
          : i,
      ),
    );
    refreshSummary?.();
  }

  function markArchived(id: string) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, archived: true } : i)),
    );
    setSelectedId(null);
    refreshSummary?.();
  }

  return (
    <div className="admin-section">
      <p className="page-small">
        Private contact inquiries and notification delivery status.
      </p>

      <div className={`admin-inbox${selected ? " admin-inbox--detail" : ""}`}>
        <section className="admin-inbox-list" aria-label="Messages">
          <div role="group" aria-label="Message status" className="admin-tabs">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tab === t.id}
                className="admin-tab"
                onClick={() => {
                  setTab(t.id);
                  setSelectedId(null);
                }}
              >
                {t.label}{" "}
                <span
                  className="admin-mono"
                  title={
                    hasMore ? "Counts cover loaded messages only" : undefined
                  }
                >
                  {count(t.id)}
                  {hasMore ? "+" : ""}
                </span>
              </button>
            ))}
          </div>
          <div>
            {loading && items.length === 0 && (
              <p role="status" className="ops-loading">
                <Loader2 className="ops-spinner" size={18} aria-hidden="true" />
                Loading messages…
              </p>
            )}
            {error && (
              <div role="alert" className="page-notice page-notice--error">
                <AlertCircle size={20} aria-hidden="true" />
                <span>Could not load messages.</span>
                <button
                  type="button"
                  className="studio-button-secondary studio-button--sm"
                  onClick={() => void load(failedPage.current)}
                >
                  Try again
                </button>
              </div>
            )}
            {!loading && !error && visible.length === 0 && (
              <p className="ops-empty">
                {tab === "open"
                  ? "No open messages."
                  : tab === "replied"
                    ? "No replied messages yet."
                    : "No archived messages."}
              </p>
            )}
            {visible.length > 0 && (
              <ul className="admin-rows">
                {visible.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      className="admin-row"
                      aria-current={row.id === selectedId ? "true" : undefined}
                      onClick={() => setSelectedId(row.id)}
                    >
                      <span className="admin-row-top">
                        <strong>{row.name}</strong>
                        <time className="admin-mono" dateTime={row.created_at}>
                          {formatWhen(row.created_at)}
                        </time>
                      </span>
                      <span className="admin-row-snippet">{row.message}</span>
                      {row.reply_count > 0 && (
                        <span className="admin-mono admin-row-meta">
                          {row.reply_count} repl
                          {row.reply_count === 1 ? "y" : "ies"}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {hasMore && (
              <div className="ops-pager">
                <button
                  type="button"
                  className="studio-button-secondary"
                  disabled={loading}
                  onClick={() => void load(page + 1)}
                >
                  {loading ? "Loading…" : "Load more"}
                </button>
              </div>
            )}
          </div>
        </section>

        <div className="admin-inbox-detail">
          {selected ? (
            <>
              <button
                type="button"
                className="studio-link admin-back"
                onClick={() => setSelectedId(null)}
              >
                ← All messages
              </button>
              <InquiryDetail
                key={selected.id}
                inquiry={selected}
                canReply={canReply}
                onArchived={markArchived}
                onReplied={markReplied}
              />
            </>
          ) : (
            <p className="ops-empty admin-detail-empty">
              Select a message to read it.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function InboxPage() {
  const { me } = useAdmin();
  if (!me.permissions.includes("inquiries.manage")) return <Forbidden />;
  return <InboxBody />;
}
