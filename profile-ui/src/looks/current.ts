import { LOOK_IDS, type LookId } from "./registry";
import { resolveAppearance, type Appearance } from "./resolve";
import bundled from "./schedule.json";
import seasons from "./seasons.json";
import { currentSite } from "./site";

export const LOOK_STORAGE_KEY = "portfolio-paradigm";
export const SEASON_STORAGE_KEY = "portfolio-seasons";

export interface SeasonPalette {
  ground: string;
  accent: string;
  onAccent: string;
  particle: string;
}
export type SeasonEffect = "snow" | "leaves" | "petals";
export interface Season {
  label: string;
  effect: SeasonEffect;
  /** Particles on a desktop screen; phones get half. */
  count: number;
  light: SeasonPalette;
  dark: SeasonPalette;
}

export const SEASONS = seasons as Record<string, Season>;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Storage can be disabled.
  }
}

/** What this visitor should see right now. Browser only. */
export function currentAppearance(schedule = currentSite()): Appearance {
  return resolveAppearance({
    now: new Date(),
    schedule,
    seasonIds: Object.keys(SEASONS),
    storedLook: read(LOOK_STORAGE_KEY),
    seasonsOff: read(SEASON_STORAGE_KEY) === "off",
    search: location.search,
  });
}

/** Look for the server render and for components used outside a provider. */
export const DEFAULT_LOOK: LookId =
  LOOK_IDS.find((id) => id === bundled.defaultLook) ?? "studio";

const PALETTE_KEYS = ["ground", "accent", "onAccent", "particle"] as const;

/** Reflects the season on <html>; seasons.css turns these into the active palette. */
export function applySeason(id: string | null): void {
  const root = document.documentElement;
  const season = id ? SEASONS[id] : undefined;
  if (id && season) root.dataset.season = id;
  else delete root.dataset.season;
  for (const mode of ["light", "dark"] as const)
    for (const key of PALETTE_KEYS) {
      const name = `--season-${mode}-${key}`;
      if (season) root.style.setProperty(name, season[mode][key]);
      else root.style.removeProperty(name);
    }
}
