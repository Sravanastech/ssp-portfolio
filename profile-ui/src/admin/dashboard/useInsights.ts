import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  fetchInsights,
  RANGES,
  type Insights,
  type RangeDays,
} from "@/api/insightsApi";
import { useAdmin } from "../AdminContext";

export type InsightsState =
  | { status: "loading"; stale?: Insights }
  | { status: "ready"; data: Insights; updatedAt: Date }
  | { status: "error"; stale?: Insights };

/** Range from `?range=`; anything outside 7/30/90 means 30. */
export function parseRange(raw: string | null): RangeDays {
  const n = Number(raw);
  return (RANGES as readonly number[]).includes(n) ? (n as RangeDays) : 30;
}

export function useInsights() {
  const { getToken } = useAdmin();
  const [params, setParams] = useSearchParams();
  const days = parseRange(params.get("range"));
  const [state, setState] = useState<InsightsState>({ status: "loading" });
  const seq = useRef(0);
  const last = useRef<Insights | undefined>(undefined);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setState({ status: "loading", stale: last.current });
    try {
      const data = await fetchInsights(await getToken(), days);
      if (mine !== seq.current) return;
      last.current = data;
      setState({ status: "ready", data, updatedAt: new Date() });
    } catch {
      if (mine === seq.current)
        setState({ status: "error", stale: last.current });
    }
  }, [getToken, days]);

  useEffect(() => {
    void load();
    return () => {
      seq.current += 1;
    };
  }, [load]);

  const setDays = useCallback(
    (next: RangeDays) =>
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          p.set("range", String(next));
          return p;
        },
        { replace: true },
      ),
    [setParams],
  );

  return { days, setDays, state, refresh: load };
}
