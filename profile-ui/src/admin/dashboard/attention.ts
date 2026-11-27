import type { Insights } from "@/api/insightsApi";

type Item = { key: string; text: string; to: string };

export function attentionItems(data: Insights): Item[] {
  const { kpis } = data;
  const out: Item[] = [];
  if (kpis.openInquiries)
    out.push({
      key: "open",
      text: `${kpis.openInquiries.toLocaleString()} open ${kpis.openInquiries === 1 ? "inquiry" : "inquiries"} waiting`,
      to: "/admin/inbox",
    });
  if (kpis.pendingChanges)
    out.push({
      key: "pending",
      text: `${kpis.pendingChanges.toLocaleString()} ${kpis.pendingChanges === 1 ? "change" : "changes"} not live yet`,
      to: "/admin/content",
    });
  if (kpis.lastRelease?.status.toLowerCase() === "failed")
    out.push({
      key: "release",
      text: "The last release failed",
      to: "/admin/content",
    });
  if (kpis.deniedEvents?.current)
    out.push({
      key: "denied",
      text: `${kpis.deniedEvents.current.toLocaleString()} denied ${kpis.deniedEvents.current === 1 ? "attempt" : "attempts"} in this period`,
      to: "/admin/settings/audit",
    });
  return out;
}
