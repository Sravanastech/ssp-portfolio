import { adminFetch } from "./adminApi";

export type Period = { current: number; previous: number };
export type DayPoint = { date: string; count: number };

export type Insights = {
  range: { days: number; from: string; to: string };
  kpis: {
    openInquiries?: number;
    inquiries?: Period;
    replies?: Period;
    medianReplyHours?: number | null;
    resumeVisitors?: Period;
    pendingChanges?: number;
    lastRelease?: {
      id: number;
      status: string;
      finishedAt?: string | null;
    } | null;
    deniedEvents?: Period;
    teamMembers?: number;
  };
  series: {
    inquiries?: DayPoint[];
    replies?: DayPoint[];
    resumeVisitors?: DayPoint[];
    adminActions?: DayPoint[];
  };
  recent: {
    inquiries?: {
      id: string;
      name: string;
      createdAt: string;
      replied: boolean;
    }[];
    activity?: {
      at: string;
      actorName: string | null;
      action: string;
      outcome: string;
    }[];
  };
};

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];

/** GET /api/admin/insights?days=; fields appear only with the caller's permissions. */
export async function fetchInsights(
  token: string,
  days: RangeDays,
): Promise<Insights> {
  const raw = await adminFetch<Partial<Insights> | null>(
    token,
    `/insights?days=${days}`,
  );
  return {
    range: raw?.range ?? { days, from: "", to: "" },
    kpis: raw?.kpis ?? {},
    series: raw?.series ?? {},
    recent: raw?.recent ?? {},
  };
}
