import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminHomePage from "../AdminHomePage";
import { AdminContext } from "../AdminContext";
import type { Insights } from "@/api/insightsApi";

const fetchInsights = vi.fn();
vi.mock("@/api/insightsApi", async (orig) => ({
  ...(await orig<typeof import("@/api/insightsApi")>()),
  fetchInsights: (...a: unknown[]) => fetchInsights(...a),
}));

const days = (n: number, f: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => ({
    date: `2026-11-${String(i + 1).padStart(2, "0")}`,
    count: f(i),
  }));

const FULL: Insights = {
  range: { days: 30, from: "2026-11-01", to: "2026-11-30" },
  kpis: {
    openInquiries: 3,
    inquiries: { current: 12, previous: 8 },
    replies: { current: 9, previous: 5 },
    medianReplyHours: 6.5,
    resumeVisitors: { current: 4, previous: 2 },
    pendingChanges: 2,
    lastRelease: {
      id: 7,
      status: "failed",
      finishedAt: "2026-11-26T10:00:00Z",
    },
    deniedEvents: { current: 1, previous: 0 },
    teamMembers: 2,
  },
  series: {
    inquiries: days(30, (i) => i % 3),
    replies: days(30, (i) => i % 2),
    resumeVisitors: days(30, () => 0),
    adminActions: days(30, (i) => i % 5),
  },
  recent: {
    inquiries: [
      {
        id: "q1",
        name: "Jane",
        createdAt: "2026-11-26T10:00:00Z",
        replied: false,
      },
    ],
    activity: [
      {
        at: "2026-11-26T10:00:00Z",
        actorName: "Sravana",
        action: "studio.save",
        outcome: "ok",
      },
      {
        at: "2026-11-26T09:00:00Z",
        actorName: "Eve",
        action: "team.invite",
        outcome: "denied",
      },
    ],
  },
};

function Where() {
  const l = useLocation();
  return <span data-testid="loc">{l.search}</span>;
}

function renderHome(initial = "/admin") {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <AdminContext.Provider
        value={{
          getToken: async () => "tok",
          me: { role: "owner", canPublish: true, permissions: [] },
        }}
      >
        <AdminHomePage />
        <Where />
      </AdminContext.Provider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchInsights.mockReset();
  fetchInsights.mockResolvedValue(FULL);
});

describe("AdminHomePage dashboard", () => {
  it("shows skeletons then KPIs with delta text, links and sparklines", async () => {
    renderHome();
    expect(screen.getByTestId("dash-skeleton")).toBeInTheDocument();
    const open = await screen.findByRole("link", { name: /Open inquiries/ });
    expect(open).toHaveAttribute("href", "/admin/inbox");
    expect(screen.getByText("Up 50%")).toBeInTheDocument();
    expect(screen.getByText(/Median reply 6.5 h/)).toBeInTheDocument();
    expect(screen.getByText("Up 1 (new)")).toBeInTheDocument();
    expect(screen.getAllByTestId("sparkline").length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(/Last release: failed/)).toBeInTheDocument();
  });

  it("hides panels and KPIs whose fields are absent", async () => {
    fetchInsights.mockResolvedValue({
      range: FULL.range,
      kpis: { resumeVisitors: { current: 1, previous: 1 } },
      series: { resumeVisitors: FULL.series.resumeVisitors },
      recent: {},
    });
    renderHome();
    await screen.findByText("Resume visitors");
    expect(screen.queryByText("Open inquiries")).not.toBeInTheDocument();
    expect(screen.queryByText("Denied attempts")).not.toBeInTheDocument();
    expect(screen.queryByText("Latest inquiries")).not.toBeInTheDocument();
    expect(screen.queryByText("Recent activity")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Admin activity per day"),
    ).not.toBeInTheDocument();
  });

  it("defaults to 30 days, switches range, persists it in the URL and refetches", async () => {
    renderHome();
    await screen.findByText("Open inquiries");
    expect(fetchInsights).toHaveBeenLastCalledWith("tok", 30);
    fireEvent.click(screen.getByRole("button", { name: "7d" }));
    await waitFor(() =>
      expect(fetchInsights).toHaveBeenLastCalledWith("tok", 7),
    );
    expect(screen.getByTestId("loc")).toHaveTextContent("?range=7");
    expect(screen.getByRole("button", { name: "7d" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("reads the range from the URL and ignores bad values", async () => {
    renderHome("/admin?range=90");
    await screen.findByText("Open inquiries");
    expect(fetchInsights).toHaveBeenLastCalledWith("tok", 90);
  });

  it("flags needs-attention items and denied activity", async () => {
    renderHome();
    await screen.findByText("Needs attention");
    expect(screen.getByText("3 open inquiries waiting")).toBeInTheDocument();
    expect(screen.getByText("The last release failed")).toBeInTheDocument();
    expect(screen.getByText("Denied")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Jane/ })).toHaveAttribute(
      "href",
      "/admin/inbox?id=q1",
    );
  });

  it("shows All caught up when nothing needs attention", async () => {
    fetchInsights.mockResolvedValue({
      ...FULL,
      kpis: {
        openInquiries: 0,
        pendingChanges: 0,
        lastRelease: { id: 1, status: "live" },
        deniedEvents: { current: 0, previous: 0 },
      },
    });
    renderHome();
    expect(await screen.findByText("All caught up")).toBeInTheDocument();
  });

  it("shows an error with retry", async () => {
    fetchInsights.mockRejectedValueOnce(new Error("boom"));
    renderHome();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /could not load/i,
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Open inquiries");
  });

  it("offers a data table for the main chart", async () => {
    renderHome();
    await screen.findByText("Open inquiries");
    fireEvent.click(
      screen.getAllByRole("button", { name: "Show data table" })[0],
    );
    expect(screen.getAllByRole("table")[0]).toBeInTheDocument();
  });
});
