import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { prefersReducedMotion } from "@/lib/motion";
import {
  applySeason,
  currentAppearance,
  DEFAULT_LOOK,
  LOOK_STORAGE_KEY,
  SEASON_STORAGE_KEY,
} from "@/looks/current";
import { loadLook } from "@/looks/lookModules";
import { LOOKS, type LookId } from "@/looks/registry";
import type { Schedule } from "@/looks/resolve";
import {
  currentSite,
  fetchSite,
  parseSiteText,
  SITE_STORAGE_KEY,
} from "@/looks/site";
import { prefetchAetherStyles } from "./paradigmStyles";

/** The active look. "Paradigm" is the older name, kept in the DOM attribute and storage key. */
export type Paradigm = LookId;

export interface ParadigmOrigin {
  x: number;
  y: number;
}

export interface ParadigmContextValue {
  paradigm: Paradigm;
  isAether: boolean;
  setParadigm: (next: Paradigm, origin?: ParadigmOrigin) => void;
  /** Experience mode on, or back to whatever the site shows by default. */
  toggleParadigm: (origin?: ParadigmOrigin) => void;
  prefetchAether: () => void;
  /** Active season id, or null. */
  season: string | null;
  /** True when a season would show if the visitor had not turned seasons off. */
  seasonAvailable: boolean;
  setSeasonsOff: (off: boolean) => void;
  /** Forgets the visitor's look and season choices, so the schedule decides again. */
  resetLook: (origin?: ParadigmOrigin) => void;
  /** Shows settings the owner just saved, here and in this browser's other tabs. */
  adoptSite: (site: Schedule, origin?: ParadigmOrigin) => void;
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition: () => void;
}

type StartViewTransition = (cb: () => void) => ViewTransitionLike;

const SHOCKWAVE_MS = 680;
const SHOCKWAVE_EASING = "cubic-bezier(0.16, 1, 0.3, 1)";

// Default value keeps components usable outside a provider (no-op controls, default design).
const noop = () => undefined;
const ParadigmContext = createContext<ParadigmContextValue>({
  paradigm: DEFAULT_LOOK,
  isAether: false,
  setParadigm: noop,
  toggleParadigm: noop,
  prefetchAether: noop,
  season: null,
  seasonAvailable: false,
  setSeasonsOff: noop,
  resetLook: noop,
  adoptSite: noop,
});

/** Saves a choice, or forgets it when `value` is null. */
function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be disabled; the in-memory choice still applies.
  }
}

function readSeasonsOff(): boolean {
  try {
    return localStorage.getItem(SEASON_STORAGE_KEY) === "off";
  } catch {
    return false;
  }
}

function getStartViewTransition(): StartViewTransition | null {
  if (typeof document === "undefined") return null;
  const start = (
    document as Document & { startViewTransition?: StartViewTransition }
  ).startViewTransition;
  return typeof start === "function" ? start.bind(document) : null;
}

function announcementFor(next: Paradigm, previous: Paradigm): string {
  if (next === "aether")
    return "Experience mode on: cinematic version of this site";
  if (previous === "aether") return "Experience mode off";
  return `Look changed to ${LOOKS[next].label}`;
}

/** Everything a look needs on screen before it can be shown. */
function loadStyles(look: Paradigm): Promise<void> {
  return look === "aether" ? prefetchAetherStyles() : loadLook(look);
}

// Never hold the toggle hostage to a slow stylesheet chunk: after this, snapshot anyway.
const STYLE_READY_TIMEOUT_MS = 1000;

// The CDN holds the settings for a minute, so asking more often is pointless.
const RECHECK_MS = 60_000;

function boundedWait(p: Promise<void>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    p.then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      () => {
        clearTimeout(timer);
        resolve();
      },
    );
  });
}

function maxRadius(x: number, y: number): number {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
}

export function ParadigmProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(() =>
    typeof window === "undefined"
      ? { look: DEFAULT_LOOK, season: null }
      : currentAppearance(),
  );
  const [paradigm, setParadigmState] = useState<Paradigm>(initial.look);
  const [season, setSeason] = useState(initial.season);
  const [seasonsOff, setSeasonsOffState] = useState(
    () => typeof window !== "undefined" && readSeasonsOff(),
  );
  const [announcement, setAnnouncement] = useState("");

  // Latest requested paradigm; updated synchronously so rapid toggles never race.
  const targetRef = useRef<Paradigm>(paradigm);
  // The View Transition currently in flight, if any.
  const inflightRef = useRef<ViewTransitionLike | null>(null);

  const apply = useCallback((next: Paradigm) => {
    flushSync(() => setParadigmState(next));
    if (typeof document !== "undefined") {
      document.documentElement.dataset.paradigm = next;
    }
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.paradigm = paradigm;
  }, [paradigm]);

  // A look may opt out of seasons, so the active season depends on both.
  const shownSeason = LOOKS[paradigm].seasonal ? season : null;
  useLayoutEffect(() => {
    applySeason(shownSeason);
  }, [shownSeason]);

  useEffect(() => {
    void loadStyles(targetRef.current);
  }, []);

  const setSeasonsOff = useCallback((off: boolean) => {
    store(SEASON_STORAGE_KEY, off ? "off" : null);
    setSeasonsOffState(off);
    setSeason(off ? null : currentAppearance().season);
  }, []);

  const prefetchAether = useCallback(() => {
    void prefetchAetherStyles();
  }, []);

  const transitionTo = useCallback(
    (next: Paradigm, origin?: ParadigmOrigin) => {
      if (typeof window === "undefined") return;
      void loadStyles(next);

      setAnnouncement(announcementFor(next, targetRef.current));
      targetRef.current = next;
      const root = document.documentElement;

      // Supersede any transition still in flight; its update callback still runs.
      inflightRef.current?.skipTransition();
      inflightRef.current = null;

      const startViewTransition = getStartViewTransition();
      if (!startViewTransition || prefersReducedMotion()) {
        delete root.dataset.paradigmTransition; // a skipped portal must not leave its marker behind
        apply(next);
        return;
      }

      const x = origin?.x ?? window.innerWidth / 2;
      const y = origin?.y ?? window.innerHeight / 2;

      root.dataset.paradigmTransition = "portal";
      // Snapshot only after the target CSS is in, so the portal never reveals unstyled content.
      const vt = startViewTransition(async () => {
        await boundedWait(
          loadStyles(targetRef.current),
          STYLE_READY_TIMEOUT_MS,
        );
        apply(targetRef.current);
      });
      inflightRef.current = vt;

      vt.ready
        .then(() => {
          if (inflightRef.current !== vt) return; // superseded by a newer toggle
          root.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${maxRadius(x, y)}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: SHOCKWAVE_MS,
              easing: SHOCKWAVE_EASING,
              pseudoElement: "::view-transition-new(root)",
            },
          );
        })
        .catch(() => {
          // ready rejects when the transition is skipped; nothing to animate.
        });

      vt.finished
        .catch(() => undefined)
        .finally(() => {
          if (inflightRef.current === vt) {
            inflightRef.current = null;
            delete root.dataset.paradigmTransition;
          }
        });
    },
    [apply],
  );

  const setParadigm = useCallback(
    (next: Paradigm, origin?: ParadigmOrigin) => {
      store(LOOK_STORAGE_KEY, next);
      transitionTo(next, origin);
    },
    [transitionTo],
  );

  const resetLook = useCallback(
    (origin?: ParadigmOrigin) => {
      store(LOOK_STORAGE_KEY, null);
      setSeasonsOff(false);
      const { look } = currentAppearance();
      if (look !== targetRef.current) transitionTo(look, origin);
    },
    [setSeasonsOff, transitionTo],
  );

  const toggleParadigm = useCallback(
    (origin?: ParadigmOrigin) => {
      if (targetRef.current !== "aether") return setParadigm("aether", origin);
      store(LOOK_STORAGE_KEY, null);
      const { look } = currentAppearance();
      // The site itself may be running Experience mode: leaving it is then a choice to save.
      if (look === "aether") setParadigm("studio", origin);
      else transitionTo(look, origin);
    },
    [setParadigm, transitionTo],
  );

  const applySite = useCallback(
    (site: Schedule, origin?: ParadigmOrigin) => {
      const next = currentAppearance(site);
      setSeason(next.season);
      if (next.look !== targetRef.current) transitionTo(next.look, origin);
    },
    [transitionTo],
  );

  const adoptSite = useCallback(
    (site: Schedule, origin?: ParadigmOrigin) => {
      // The owner's own earlier pick would hide the change they just made.
      store(LOOK_STORAGE_KEY, null);
      store(SITE_STORAGE_KEY, JSON.stringify(site));
      applySite(site, origin);
    },
    [applySite],
  );

  // Follow the owner's settings: from another tab at once, from the server on arrival and
  // whenever the visitor comes back to the tab. A preview link keeps showing its preview.
  useEffect(() => {
    if (/[?&](look|season|date)=/.test(window.location.search)) return;
    let live = true;
    let checkedAt = 0;
    const check = async () => {
      if (document.hidden || Date.now() - checkedAt < RECHECK_MS) return;
      checkedAt = Date.now();
      const site = await fetchSite();
      if (!live || !site || site.version <= currentSite().version) return;
      store(SITE_STORAGE_KEY, JSON.stringify(site));
      // Never swap the page under someone reading it; the next visit shows the change.
      if (window.scrollY < window.innerHeight / 2) applySite(site);
    };
    const onStorage = (event: StorageEvent) => {
      const site =
        event.key === SITE_STORAGE_KEY && parseSiteText(event.newValue);
      if (site) applySite(site);
    };
    void check();
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", check);
    return () => {
      live = false;
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", check);
    };
  }, [applySite]);

  const value = useMemo<ParadigmContextValue>(
    () => ({
      paradigm,
      isAether: paradigm === "aether",
      setParadigm,
      toggleParadigm,
      prefetchAether,
      season: shownSeason,
      seasonAvailable:
        LOOKS[paradigm].seasonal && (seasonsOff || season !== null),
      setSeasonsOff,
      resetLook,
      adoptSite,
    }),
    [
      paradigm,
      setParadigm,
      toggleParadigm,
      prefetchAether,
      season,
      shownSeason,
      seasonsOff,
      setSeasonsOff,
      resetLook,
      adoptSite,
    ],
  );

  return (
    <ParadigmContext.Provider value={value}>
      {children}
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </ParadigmContext.Provider>
  );
}

export function useParadigm(): ParadigmContextValue {
  return useContext(ParadigmContext);
}
