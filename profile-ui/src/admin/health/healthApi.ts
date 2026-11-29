import { adminFetch } from "@/api/adminApi";
import type { VitalName } from "@/lib/telemetry";

export const HEALTH_DAYS = [7, 28] as const;
export type HealthDays = (typeof HEALTH_DAYS)[number];

export type VitalRow = {
  name: VitalName;
  p75: number | null;
  samples: number;
  goodShare: number | null;
  byPath: { path: string; p75: number | null; samples: number }[];
};
export type ClientError = {
  fingerprint: string;
  message: string;
  source: string | null;
  path: string | null;
  release: string | null;
  count: number;
  lastSeen: string;
};
export type ServerError = {
  name: string;
  path: string | null;
  count: number;
  lastSeen: string;
};
export type SiteHealth = {
  days: number;
  vitals: VitalRow[];
  clientErrors: ClientError[];
  serverErrors: ServerError[];
};

export function fetchSiteHealth(
  token: string,
  days: HealthDays,
): Promise<SiteHealth> {
  return adminFetch<SiteHealth>(token, `/health?days=${days}`);
}

export function formatVital(name: VitalName, value: number): string {
  if (name === "CLS") return value.toFixed(2);
  return value >= 1000
    ? `${(value / 1000).toFixed(1)} s`
    : `${Math.round(value)} ms`;
}
