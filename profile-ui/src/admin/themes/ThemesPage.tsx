import { useCallback, useEffect, useState, type MouseEvent } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { adminFetch, AdminApiError } from "@/api/adminApi";
import { SEASONS } from "@/looks/current";
import { LOOK_IDS, LOOKS } from "@/looks/registry";
import {
  entryMatches,
  newYorkDay,
  resolveAppearance,
  type Schedule,
  type ScheduleEntry,
} from "@/looks/resolve";
import bundled from "@/looks/schedule.json";
import { useParadigm } from "@/theme/ParadigmContext";
import { useAdmin } from "../AdminContext";
import Forbidden from "../Forbidden";
import AdminFooterBar from "../layout/AdminFooterBar";
import "@/styles/pages.css";
import "@/styles/admin.css";
import "./themes.css";

// Real screenshots of the home page, one per look.
const SHOTS = import.meta.glob<string>("./shots/*.webp", {
  eager: true,
  import: "default",
});

const today = () => newYorkDay(new Date());

/** What a visitor without choices of their own sees today. */
function visitorsSee(site: Schedule): string {
  const { look, season } = resolveAppearance({
    now: new Date(),
    schedule: site,
    seasonIds: Object.keys(SEASONS),
    storedLook: null,
    seasonsOff: false,
    search: "",
  });
  return season
    ? `${LOOKS[look].label} with ${SEASONS[season].label}`
    : LOOKS[look].label;
}

function problemWith(entry: ScheduleEntry): string | null {
  if (!entry.from || !entry.to) return "Pick a start and an end date.";
  if (!entry.look && !entry.season) return "Pick a theme or a season.";
  if (entry.repeat !== "yearly" && entry.to < entry.from)
    return "The end date is before the start date.";
  return null;
}

function EntryRow({
  entry,
  index,
  count,
  running,
  onChange,
  onMove,
  onRemove,
}: {
  entry: ScheduleEntry;
  index: number;
  count: number;
  running: boolean;
  onChange: (change: Partial<ScheduleEntry>) => void;
  onMove: (by: number) => void;
  onRemove: () => void;
}) {
  const problem = problemWith(entry);
  const on = entry.enabled !== false;
  const name = `Date range ${index + 1}`;
  const preview = new URLSearchParams({
    ...(entry.look && { look: entry.look }),
    season: entry.season || "none",
  });
  return (
    <li className="themes-entry" aria-label={name}>
      <div className="themes-entry-fields">
        <div className="field">
          <label className="field-label" htmlFor={`${entry.id}-from`}>
            From
          </label>
          <input
            id={`${entry.id}-from`}
            className="field-input"
            type="date"
            value={entry.from}
            onChange={(e) => onChange({ from: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${entry.id}-to`}>
            To
          </label>
          <input
            id={`${entry.id}-to`}
            className="field-input"
            type="date"
            value={entry.to}
            onChange={(e) => onChange({ to: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${entry.id}-look`}>
            Theme
          </label>
          <select
            id={`${entry.id}-look`}
            className="field-input"
            value={entry.look ?? ""}
            onChange={(e) => onChange({ look: e.target.value || null })}
          >
            <option value="">Keep the default</option>
            {LOOK_IDS.map((id) => (
              <option key={id} value={id}>
                {LOOKS[id].label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${entry.id}-season`}>
            Season
          </label>
          <select
            id={`${entry.id}-season`}
            className="field-input"
            value={entry.season ?? ""}
            onChange={(e) => onChange({ season: e.target.value || null })}
          >
            <option value="">None</option>
            {Object.entries(SEASONS).map(([id, season]) => (
              <option key={id} value={id}>
                {season.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="themes-entry-tools">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={`${name} active`}
          className="admin-switch"
          onClick={() => onChange({ enabled: !on })}
        >
          <span className="admin-switch-track" aria-hidden="true" />
          {!on ? "Off" : running ? "On, running today" : "On"}
        </button>
        <label className="admin-check">
          <input
            type="checkbox"
            checked={entry.repeat === "yearly"}
            onChange={(e) =>
              onChange({ repeat: e.target.checked ? "yearly" : null })
            }
          />
          <span>Every year</span>
        </label>
        <a
          className="themes-preview"
          href={`/?${preview}`}
          target="_blank"
          rel="noreferrer"
          aria-label={`Preview ${name.toLowerCase()} in a new tab`}
        >
          Preview
          <ExternalLink size={14} aria-hidden="true" />
        </a>
        <span className="themes-entry-order">
          <button
            type="button"
            className="admin-icon-btn"
            aria-label={`Move ${name.toLowerCase()} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            <ArrowUp size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="admin-icon-btn"
            aria-label={`Move ${name.toLowerCase()} down`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDown size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="admin-icon-btn"
            aria-label={`Remove ${name.toLowerCase()}`}
            onClick={onRemove}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </span>
      </div>
      {problem && (
        <p role="alert" className="field-error">
          {problem}
        </p>
      )}
    </li>
  );
}

function ThemesPageBody({ getToken }: { getToken: () => Promise<string> }) {
  const { adoptSite } = useParadigm();
  const [saved, setSaved] = useState<Schedule | null>(null);
  const [draft, setDraft] = useState<Schedule | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const live = await adminFetch<Schedule | undefined>(
        await getToken(),
        "/appearance",
      );
      // Nothing saved yet: the site runs on the settings bundled with this build.
      const site = live ?? { ...bundled, version: 0 };
      setSaved(site);
      setDraft(site);
    } catch (e) {
      setError(
        e instanceof AdminApiError
          ? e.message
          : "Could not load the theme settings. Please retry.",
      );
    }
  }, [getToken]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!saved || !draft)
    return error ? (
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
    ) : (
      <p role="status" className="ops-loading">
        <Loader2 className="ops-spinner" size={18} aria-hidden="true" />
        Loading themes…
      </p>
    );

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const invalid = draft.entries.some((entry) => problemWith(entry));
  const day = today();

  const edit = (change: Partial<Schedule>) => {
    setNotice("");
    setDraft({ ...draft, ...change });
  };
  const editEntry = (index: number, change: Partial<ScheduleEntry>) =>
    edit({
      entries: draft.entries.map((entry, i) =>
        i === index ? { ...entry, ...change } : entry,
      ),
    });
  const move = (index: number, by: number) => {
    const entries = [...draft.entries];
    const [entry] = entries.splice(index, 1);
    entries.splice(index + by, 0, entry);
    edit({ entries });
  };

  const goLive = async (event: MouseEvent<HTMLButtonElement>) => {
    const { left, top, width, height } =
      event.currentTarget.getBoundingClientRect();
    setSaving(true);
    setError("");
    try {
      const site = await adminFetch<Schedule>(await getToken(), "/appearance", {
        method: "PUT",
        body: draft,
      });
      setSaved(site);
      setDraft(site);
      setNotice(
        `Live now: ${visitorsSee(site)}. New visits pick it up within about a minute.`,
      );
      adoptSite(site, { x: left + width / 2, y: top + height / 2 });
    } catch (e) {
      setError(
        e instanceof AdminApiError
          ? e.message
          : "Could not save. Nothing changed on the site.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-section">
      <p className="themes-now">
        Visitors see <strong>{visitorsSee(saved)}</strong> today.
        {dirty && !invalid && (
          <>
            {" "}
            After you go live: <strong>{visitorsSee(draft)}</strong>.
          </>
        )}
      </p>
      <p role="status" className={notice ? "page-notice" : "sr-only"}>
        {notice}
      </p>
      {error && (
        <p role="alert" className="page-notice page-notice--error">
          <AlertCircle size={20} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      <section className="admin-block" aria-labelledby="default-title">
        <h2 id="default-title" className="admin-subtitle">
          Default theme
        </h2>
        <p className="page-small">
          Shown whenever no date range below picks another. Visitors can still
          choose their own.
        </p>
        <div
          role="radiogroup"
          aria-labelledby="default-title"
          className="themes-grid"
        >
          {LOOK_IDS.map((id) => (
            <div key={id} className="themes-card">
              <label className="themes-pick">
                <img
                  src={SHOTS[`./shots/${id}.webp`]}
                  alt=""
                  width={640}
                  height={400}
                />
                <span className="themes-pick-text">
                  <input
                    type="radio"
                    name="default-look"
                    value={id}
                    checked={draft.defaultLook === id}
                    aria-describedby={`${id}-hint`}
                    onChange={() => edit({ defaultLook: id })}
                  />
                  <span className="themes-name">{LOOKS[id].label}</span>
                </span>
              </label>
              <p id={`${id}-hint`} className="page-small">
                {LOOKS[id].hint}
              </p>
              <a
                className="themes-preview"
                href={`/?look=${id}`}
                target="_blank"
                rel="noreferrer"
                aria-label={`Preview ${LOOKS[id].label} in a new tab`}
              >
                Preview
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-block" aria-labelledby="schedule-title">
        <div className="themes-schedule-head">
          <h2 id="schedule-title" className="admin-subtitle">
            Schedule
          </h2>
          <button
            type="button"
            role="switch"
            aria-checked={draft.enabled}
            aria-label="Schedule active"
            className="admin-switch"
            onClick={() => edit({ enabled: !draft.enabled })}
          >
            <span className="admin-switch-track" aria-hidden="true" />
            {draft.enabled ? "On" : "Off"}
          </button>
        </div>
        <p className="page-small">
          Both days count, in New York time. When ranges overlap, the higher one
          wins.
        </p>
        {draft.entries.length === 0 && (
          <p className="ops-empty">
            No date ranges yet. Add one to change the theme or season on its
            own.
          </p>
        )}
        <ol className="themes-entries">
          {draft.entries.map((entry, index) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              index={index}
              count={draft.entries.length}
              running={draft.enabled && entryMatches(entry, day)}
              onChange={(change) => editEntry(index, change)}
              onMove={(by) => move(index, by)}
              onRemove={() =>
                edit({ entries: draft.entries.filter((_, i) => i !== index) })
              }
            />
          ))}
        </ol>
        <button
          type="button"
          className="studio-button-secondary studio-button--sm themes-add"
          disabled={draft.entries.length >= 50}
          onClick={() =>
            edit({
              entries: [
                ...draft.entries,
                { id: crypto.randomUUID(), enabled: true, from: day, to: day },
              ],
            })
          }
        >
          <Plus size={16} aria-hidden="true" />
          Add date range
        </button>
      </section>

      {dirty && (
        <AdminFooterBar label="Unsaved theme changes">
          <span className="page-small">
            {invalid ? "Fix the date ranges first." : "Not live yet."}
          </span>
          <button
            type="button"
            className="studio-button-secondary studio-button--sm themes-discard"
            disabled={saving}
            onClick={() => {
              setError("");
              setDraft(saved);
            }}
          >
            Discard
          </button>
          <button
            type="button"
            className="studio-button studio-button--sm"
            disabled={saving || invalid}
            onClick={(event) => void goLive(event)}
          >
            {saving ? "Going live…" : "Go live"}
          </button>
        </AdminFooterBar>
      )}
    </div>
  );
}

export default function ThemesPage() {
  const { me, getToken } = useAdmin();
  if (!me.permissions.includes("settings.manage")) return <Forbidden />;
  return <ThemesPageBody getToken={getToken} />;
}
