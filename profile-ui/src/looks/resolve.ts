import { isLookId, LOOKS, type LookId } from "./registry";

/** One owner-set date range. Both days are included, in New York time. */
export interface ScheduleEntry {
  id: string;
  enabled?: boolean;
  /** YYYY-MM-DD. With `repeat: "yearly"` only month and day count, and a range may cross New Year. */
  from: string;
  to: string;
  repeat?: string | null;
  look?: string | null;
  season?: string | null;
}

export interface Schedule {
  /** Save time in milliseconds; 0 for settings that were never saved from the admin. */
  version: number;
  enabled: boolean;
  defaultLook: string;
  /** First match wins, so list order is priority. */
  entries: ScheduleEntry[];
}

export interface AppearanceInput {
  now: Date;
  schedule: Schedule;
  seasonIds: readonly string[];
  storedLook: string | null;
  seasonsOff: boolean;
  /** location.search; `look`, `season` and `date` are previews and are never saved. */
  search: string;
}

export interface Appearance {
  look: LookId;
  season: string | null;
}

const FALLBACK_LOOK: LookId = "studio";
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** The calendar day in New York as YYYY-MM-DD, whatever the visitor's own time zone. */
export function newYorkDay(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function entryMatches(entry: ScheduleEntry, day: string): boolean {
  if (entry.enabled === false) return false;
  if (!DATE.test(entry.from) || !DATE.test(entry.to)) return false;
  if (entry.repeat !== "yearly") return day >= entry.from && day <= entry.to;
  const at = day.slice(5);
  const from = entry.from.slice(5);
  const to = entry.to.slice(5);
  // "To February 28" keeps running through a leap day.
  const end = to === "02-28" ? "02-29" : to;
  return from <= end ? at >= from && at <= end : at >= from || at <= end;
}

/** Decides what a visitor sees. Pure: shared by the boot script, main.tsx and React. */
export function resolveAppearance(input: AppearanceInput): Appearance {
  const { schedule, seasonIds } = input;
  const query = new URLSearchParams(input.search);
  const previewDate = query.get("date");
  const day =
    previewDate && DATE.test(previewDate) ? previewDate : newYorkDay(input.now);
  const active = schedule.enabled
    ? schedule.entries.filter((entry) => entryMatches(entry, day))
    : [];
  const knownSeason = (id: string | null | undefined): id is string =>
    !!id && seasonIds.includes(id);

  const previewLook = query.get("look");
  const look = isLookId(previewLook)
    ? previewLook
    : isLookId(input.storedLook)
      ? input.storedLook
      : (active.map((entry) => entry.look).find(isLookId) ??
        (isLookId(schedule.defaultLook)
          ? schedule.defaultLook
          : FALLBACK_LOOK));

  if (!LOOKS[look].seasonal) return { look, season: null };
  const previewSeason = query.get("season");
  if (previewSeason === "none") return { look, season: null };
  if (knownSeason(previewSeason)) return { look, season: previewSeason };
  if (input.seasonsOff) return { look, season: null };
  return {
    look,
    season: active.map((entry) => entry.season).find(knownSeason) ?? null,
  };
}
