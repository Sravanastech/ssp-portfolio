import type { DayPoint } from "@/api/insightsApi";

export type DeltaDir = "up" | "down" | "flat";
export type Delta = {
  dir: DeltaDir;
  /** Whole-number percent change; null when the previous period was zero. */
  pct: number | null;
  abs: number;
  /** True when previous was 0 and current is not. */
  isNew: boolean;
};

export function computeDelta(current: number, previous: number): Delta {
  const abs = current - previous;
  if (abs === 0) return { dir: "flat", pct: 0, abs, isNew: false };
  const dir: DeltaDir = abs > 0 ? "up" : "down";
  if (previous === 0) return { dir, pct: null, abs, isNew: true };
  return {
    dir,
    pct: Math.round((Math.abs(abs) / previous) * 100),
    abs,
    isNew: false,
  };
}

export function deltaText(d: Delta): string {
  if (d.dir === "flat") return "No change";
  const sign = d.dir === "up" ? "Up" : "Down";
  return d.isNew
    ? `${sign} ${Math.abs(d.abs).toLocaleString()} (new)`
    : `${sign} ${d.pct}%`;
}

/** Good, bad or neutral news; the UI always pairs this with an icon and text. */
export function deltaTone(
  d: Delta,
  goodWhen: "up" | "down" | "neutral",
): "good" | "bad" | "neutral" {
  if (d.dir === "flat" || goodWhen === "neutral") return "neutral";
  return d.dir === goodWhen ? "good" : "bad";
}

/** Round up to a 1/2/5 x 10^n value; never below 1 so zero data still has an axis. */
export function niceMax(max: number): number {
  if (!Number.isFinite(max) || max <= 1) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  const f = max / pow;
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return step * pow;
}

/** Evenly spaced whole-number-friendly ticks from 0 to niceMax. */
export function yTicks(max: number): number[] {
  const top = niceMax(max);
  if (top <= 5) return Array.from({ length: top + 1 }, (_, i) => i);
  const count = top % 4 === 0 ? 4 : 5;
  return Array.from({ length: count + 1 }, (_, i) => (top / count) * i);
}

/** Bar heights in px; zero data yields zeros, never NaN. */
export function barHeights(values: number[], plotHeight: number, top?: number) {
  const max = top ?? niceMax(Math.max(0, ...values));
  return values.map((v) => (v > 0 ? Math.max(2, (v / max) * plotHeight) : 0));
}

/** SVG polyline points scaled into w x h; flat baseline for zero or single-point data. */
export function sparkPoints(values: number[], w: number, h: number): string {
  if (values.length === 0) return "";
  const max = niceMax(Math.max(0, ...values));
  return values
    .map((v, i) => {
      const x = values.length > 1 ? (i * w) / (values.length - 1) : w / 2;
      const y = h - (Math.max(0, v) / max) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export const counts = (s?: DayPoint[]) => (s ?? []).map((p) => p.count);

export function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

export function formatHours(h: number): string {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Number.isInteger(h) ? h : h.toFixed(1)} h`;
  return `${(h / 24).toFixed(1)} days`;
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];

export function relativeTime(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const diff = Math.round((t - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  for (const [unit, secs] of UNITS)
    if (Math.abs(diff) >= secs)
      return rtf.format(Math.round(diff / secs), unit);
  return rtf.format(0, "second");
}

const ACTIONS: Record<string, string> = {
  "studio.save": "saved a draft",
  "studio.publish": "published changes",
  "content.publish": "published changes",
  "content.save": "saved content",
  "inquiry.reply": "replied to an inquiry",
  "inquiry.archive": "archived an inquiry",
  "team.invite": "invited a team member",
  "team.revoke": "removed a team member",
  "auth.login": "signed in",
};

/** "studio.save" becomes "saved a draft"; unknown codes become readable words. */
export function actionWords(action: string): string {
  return ACTIONS[action] ?? action.replace(/[._-]+/g, " ").trim();
}

export function formatDay(iso: string, long = false): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        ...(long ? { weekday: "short" } : {}),
      });
}
