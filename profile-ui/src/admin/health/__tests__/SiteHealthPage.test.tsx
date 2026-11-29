import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SiteHealthPage from "../SiteHealthPage";
import { formatVital } from "../healthApi";
import { AdminContext } from "../../AdminContext";
import type { Permission } from "../../permissions";
import { visibleItems } from "../../permissions";

const api = vi.hoisted(() => ({ adminFetch: vi.fn() }));
vi.mock("@/api/adminApi", async (orig) => ({
  ...(await orig<typeof import("@/api/adminApi")>()),
  adminFetch: api.adminFetch,
}));

// Same shape as the spec's GET /api/admin/health JSON.
const FIXTURE = {
  days: 7,
  vitals: [
    {
      name: "LCP",
      p75: 2100.0,
      samples: 340,
      goodShare: 0.82,
      byPath: [{ path: "/", p75: 1900.0, samples: 120 }],
    },
    { name: "INP", p75: 640, samples: 90, goodShare: 0.4, byPath: [] },
    { name: "CLS", p75: 0.12, samples: 300, goodShare: 0.7, byPath: [] },
    { name: "FCP", p75: null, samples: 0, goodShare: null, byPath: [] },
    { name: "TTFB", p75: 300, samples: 10, goodShare: 1, byPath: [] },
  ],
  clientErrors: [
    {
      fingerprint: "ab12cd34ef56ab78",
      message: "TypeError: x is undefined",
      source: "/assets/index-abc.js",
      path: "/work/",
      release: "3d1aba6",
      count: 12,
      lastSeen: "2026-11-29T10:00:00Z",
    },
  ],
  serverErrors: [
    {
      name: "NullPointerException",
      path: "/api/contact",
      count: 3,
      lastSeen: "2026-11-29T10:00:00Z",
    },
  ],
};

function renderPage(perms: Permission[] = ["audit.read"]) {
  return render(
    <AdminContext.Provider
      value={{
        getToken: async () => "tok",
        me: { role: "owner", canPublish: true, permissions: perms },
      }}
    >
      <SiteHealthPage />
    </AdminContext.Provider>,
  );
}

describe("SiteHealthPage", () => {
  beforeEach(() => {
    api.adminFetch.mockReset();
    api.adminFetch.mockResolvedValue(FIXTURE);
  });

  it("renders vitals with p75, rating, samples and top pages", async () => {
    renderPage();
    const speed = await screen.findByRole("region", {
      name: "Speed table, scrollable",
    });
    const lcp = within(speed).getByRole("row", { name: /Largest content/ });
    expect(lcp).toHaveTextContent("2.1 s");
    expect(lcp).toHaveTextContent("Good");
    expect(lcp).toHaveTextContent("340");
    expect(lcp).toHaveTextContent("1 pages");
    expect(
      within(speed).getByRole("row", { name: /Interaction/ }),
    ).toHaveTextContent("Poor");
    expect(
      within(speed).getByRole("row", { name: /Layout shift/ }),
    ).toHaveTextContent("Needs improvement");
    expect(
      within(speed).getByRole("row", { name: /First content/ }),
    ).toHaveTextContent("No data yet");
    expect(api.adminFetch).toHaveBeenCalledWith("tok", "/health?days=7");
  });

  it("lists browser and server errors", async () => {
    renderPage();
    expect(await screen.findByText("TypeError: x is undefined")).toBeVisible();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("NullPointerException")).toBeInTheDocument();
    expect(screen.getByText("/api/contact")).toBeInTheDocument();
  });

  it("shows friendly empty states", async () => {
    api.adminFetch.mockResolvedValue({
      days: 7,
      vitals: FIXTURE.vitals.map((v) => ({
        ...v,
        p75: null,
        samples: 0,
        byPath: [],
      })),
      clientErrors: [],
      serverErrors: [],
    });
    renderPage();
    expect(await screen.findByText(/No speed reports/)).toBeInTheDocument();
    expect(
      screen.getByText("No browser errors in this period."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No server errors in this period."),
    ).toBeInTheDocument();
  });

  it("shows loading, then an error with retry", async () => {
    api.adminFetch.mockRejectedValueOnce(new Error("boom"));
    renderPage();
    expect(screen.getByRole("status")).toHaveTextContent("Loading site health");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load site health",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("TypeError: x is undefined")).toBeVisible();
  });

  it("switches between 7 and 28 days", async () => {
    renderPage();
    await screen.findByText("TypeError: x is undefined");
    const seven = screen.getByRole("button", { name: "7 days" });
    expect(seven).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "28 days" }));
    await waitFor(() =>
      expect(api.adminFetch).toHaveBeenLastCalledWith("tok", "/health?days=28"),
    );
    expect(screen.getByRole("button", { name: "28 days" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("needs audit.read", async () => {
    renderPage([]);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /does not include/,
    );
    expect(api.adminFetch).not.toHaveBeenCalled();
  });

  it("is in the nav only with audit.read", () => {
    expect(visibleItems(["audit.read"]).map((n) => n.label)).toContain(
      "Site health",
    );
    expect(visibleItems(["content.edit"]).map((n) => n.label)).not.toContain(
      "Site health",
    );
  });

  it("formats values", () => {
    expect(formatVital("CLS", 0.123)).toBe("0.12");
    expect(formatVital("TTFB", 640.4)).toBe("640 ms");
    expect(formatVital("LCP", 2100)).toBe("2.1 s");
  });
});
