/**
 * First-party performance and error reports. No cookies, no ids, no third party.
 * Off unless VITE_TELEMETRY_ENABLED is "true" (deploy build only) and the visitor has
 * not sent Global Privacy Control or Do Not Track. Never throws and never logs.
 */
export type VitalName = "LCP" | "INP" | "CLS" | "FCP" | "TTFB";
export type Rating = "good" | "needs-improvement" | "poor";

const ENDPOINT = "/api/public/telemetry";
const MAX_EVENTS = 20;
const MAX_ERRORS = 5;
const MAX_BODY_CHARS = 15000;

/** [good, poor] upper bounds. */
const THRESHOLDS: Record<VitalName, [number, number]> = {
  LCP: [2500, 4000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};

export function rateVital(name: VitalName, value: number): Rating {
  const [good, poor] = THRESHOLDS[name];
  return value <= good ? "good" : value <= poor ? "needs-improvement" : "poor";
}

export function telemetryAllowed(): boolean {
  try {
    if (import.meta.env.VITE_TELEMETRY_ENABLED !== "true") return false;
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    return nav.globalPrivacyControl !== true && nav.doNotTrack !== "1";
  } catch {
    return false;
  }
}

export type VitalSample = { name: VitalName; value: number; path: string };
export type ErrorSample = {
  message: string;
  source?: string;
  line?: number;
  col?: number;
  stack?: string;
  path: string;
};

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);
/** Drops query strings and fragments from URLs inside free text (tokens often live there). */
export const scrubUrls = (s: string) =>
  s.replace(/(https?:\/\/[^\s?#]+)[?#][^\s)]*/g, "$1");

function toPath(source: string): string {
  try {
    return new URL(source, "http://x.invalid").pathname;
  } catch {
    return source.split(/[?#]/)[0];
  }
}

/** Turns raw samples into wire events (capped, trimmed, at most 20). */
export function buildEvents(vitals: VitalSample[], errors: ErrorSample[]) {
  const events: Record<string, unknown>[] = [];
  for (const v of vitals) {
    if (!Number.isFinite(v.value) || v.value < 0) continue;
    events.push({
      kind: "vital",
      name: v.name,
      value: v.value,
      rating: rateVital(v.name, v.value),
      path: clip(v.path, 200),
    });
  }
  for (const e of errors) {
    const event: Record<string, unknown> = {
      kind: "error",
      message: clip(scrubUrls(e.message), 300),
      path: clip(e.path, 200),
    };
    if (e.source) event.source = clip(toPath(e.source), 200);
    if (Number.isFinite(e.line)) event.line = e.line;
    if (Number.isFinite(e.col)) event.col = e.col;
    if (e.stack) event.stack = clip(scrubUrls(e.stack), 2000);
    events.push(event);
  }
  return events.slice(0, MAX_EVENTS);
}

type State = {
  started: boolean;
  sent: boolean;
  vitals: Partial<Record<VitalName, number>>;
  errors: ErrorSample[];
  seen: Set<string>;
  count: number;
  path: string;
  clsWindow: { value: number; first: number; last: number };
  lcpFinal: boolean;
};

const fresh = (): State => ({
  started: false,
  sent: false,
  vitals: {},
  errors: [],
  seen: new Set(),
  count: 0,
  path: "/",
  clsWindow: { value: 0, first: 0, last: 0 },
  lcpFinal: false,
});
let state = fresh();

export function resetTelemetryForTests() {
  state = fresh();
}

function observe(
  type: string,
  onEntries: (entries: PerformanceEntry[]) => void,
  extra: Record<string, unknown> = {},
) {
  try {
    const po = new PerformanceObserver((list) => {
      try {
        onEntries(list.getEntries());
      } catch {
        /* telemetry must stay silent */
      }
    });
    po.observe({ type, buffered: true, ...extra } as PerformanceObserverInit);
  } catch {
    /* entry type unsupported */
  }
}

function currentPath(): string {
  try {
    const p = location.pathname;
    return p.startsWith("/") ? p : "/";
  } catch {
    return "/";
  }
}

function recordError(message: string, extra: Partial<ErrorSample> = {}): void {
  const text = clip(message || "Unknown error", 300);
  if (state.count >= MAX_ERRORS || state.seen.has(text)) return;
  state.seen.add(text);
  state.count += 1;
  state.errors.push({ message: text, path: currentPath(), ...extra });
}

function startVitals() {
  observe("paint", (entries) => {
    for (const e of entries)
      if (e.name === "first-contentful-paint") state.vitals.FCP = e.startTime;
  });
  observe("largest-contentful-paint", (entries) => {
    if (state.lcpFinal) return;
    const last = entries[entries.length - 1];
    if (last) state.vitals.LCP = last.startTime;
  });
  const finalizeLcp = () => {
    state.lcpFinal = true;
  };
  for (const type of ["keydown", "pointerdown"])
    addEventListener(type, finalizeLcp, { once: true, capture: true });
  observe("layout-shift", (entries) => {
    const w = state.clsWindow;
    for (const raw of entries) {
      const e = raw as PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      };
      if (e.hadRecentInput) continue;
      if (
        w.value > 0 &&
        e.startTime - w.last < 1000 &&
        e.startTime - w.first < 5000
      ) {
        w.value += e.value;
      } else {
        w.value = e.value;
        w.first = e.startTime;
      }
      w.last = e.startTime;
      state.vitals.CLS = Math.max(state.vitals.CLS ?? 0, w.value);
    }
  });
  observe(
    "event",
    (entries) => {
      for (const e of entries)
        state.vitals.INP = Math.max(state.vitals.INP ?? 0, e.duration);
    },
    { durationThreshold: 40 },
  );
  try {
    const nav = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    if (nav && nav.responseStart > 0) state.vitals.TTFB = nav.responseStart;
  } catch {
    /* no navigation timing */
  }
}

function send(body: string) {
  try {
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon?.(ENDPOINT, blob)) return;
  } catch {
    /* fall through to fetch */
  }
  try {
    void Promise.resolve(
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }),
    ).catch(() => undefined);
  } catch {
    /* dropped */
  }
}

function flush() {
  try {
    if (state.sent) return;
    const vitals: VitalSample[] = (
      Object.entries(state.vitals) as [VitalName, number][]
    ).map(([name, value]) => ({ name, value, path: state.path }));
    const errors = state.errors.splice(0);
    let events = buildEvents(vitals, errors);
    if (events.length === 0) return;
    state.sent = true;
    const payload = () =>
      JSON.stringify({
        release: import.meta.env.VITE_BUILD_ID ?? "dev",
        device: matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop",
        events,
      });
    let body = payload();
    if (body.length > MAX_BODY_CHARS) {
      events = events.map((e) => ({ ...e, stack: undefined }));
      body = payload();
    }
    send(body);
  } catch {
    /* telemetry must stay silent */
  }
}

export function initTelemetry(): void {
  try {
    if (state.started || !telemetryAllowed()) return;
    state.started = true;
    state.path = currentPath();
    startVitals();
    window.addEventListener("error", (e) => {
      const ev = e as ErrorEvent;
      recordError(ev.message, {
        source: ev.filename || undefined,
        line: ev.lineno || undefined,
        col: ev.colno || undefined,
        stack:
          ev.error instanceof Error && ev.error.stack
            ? ev.error.stack
            : undefined,
      });
    });
    window.addEventListener("unhandledrejection", (e) => {
      const reason = (e as PromiseRejectionEvent).reason;
      recordError(
        reason instanceof Error
          ? `${reason.name}: ${reason.message}`
          : `Unhandled rejection: ${String(reason ?? "")}`,
        reason instanceof Error && reason.stack ? { stack: reason.stack } : {},
      );
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
    addEventListener("pagehide", flush);
  } catch {
    /* never break the page */
  }
}
