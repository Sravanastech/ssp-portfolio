import type { Schedule, ScheduleEntry } from "./resolve";
import bundled from "./schedule.json";

/**
 * The owner's theme settings. One document shape everywhere: bundled with the build
 * (schedule.json), served by GET /api/appearance, and cached in the browser so the boot
 * script can apply it before first paint. The newest version wins.
 */
export const SITE_STORAGE_KEY = "portfolio-appearance";

const isText = (value: unknown) => typeof value === "string";
const isOptionalText = (value: unknown) => value == null || isText(value);

function isEntry(value: unknown): value is ScheduleEntry {
  const entry = value as ScheduleEntry | null;
  return (
    !!entry &&
    [entry.id, entry.from, entry.to].every(isText) &&
    [entry.repeat, entry.look, entry.season].every(isOptionalText)
  );
}

/** Settings from the network or storage, or null when they are not usable. */
export function parseSite(value: unknown): Schedule | null {
  const site = value as Schedule | null;
  return !!site &&
    Number.isSafeInteger(site.version) &&
    typeof site.enabled === "boolean" &&
    isText(site.defaultLook) &&
    Array.isArray(site.entries) &&
    site.entries.every(isEntry)
    ? site
    : null;
}

export function parseSiteText(text: string | null): Schedule | null {
  try {
    return parseSite(JSON.parse(text ?? "null"));
  } catch {
    return null;
  }
}

export function currentSite(): Schedule {
  let cached: Schedule | null = null;
  try {
    cached = parseSiteText(localStorage.getItem(SITE_STORAGE_KEY));
  } catch {
    // Storage can be disabled.
  }
  return cached && cached.version > bundled.version ? cached : bundled;
}

/** The live settings, or null when none are saved or the API is unreachable. Never rejects. */
export async function fetchSite(): Promise<Schedule | null> {
  try {
    const response = await fetch("/api/appearance", {
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: "application/json" },
    });
    return response.status === 200 ? parseSite(await response.json()) : null;
  } catch {
    return null;
  }
}
