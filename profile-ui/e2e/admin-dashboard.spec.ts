import { test, expect } from "./fixtures";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { OWNER_PERMS, stubAuth0 } from "./admin-helpers";

const SHOTS =
  "/private/tmp/claude-501/-Users-ramasrinivas-Desktop-Dev-TDT-Development-profile/1fdb3c17-fd8e-4543-bf0e-8adaebb107bc/scratchpad/shots";

function series(days: number, f: (i: number) => number) {
  const end = Date.UTC(2026, 10, 27);
  return Array.from({ length: days }, (_, i) => ({
    date: new Date(end - (days - 1 - i) * 86400000).toISOString().slice(0, 10),
    count: f(i),
  }));
}

function insights(days: number) {
  return {
    range: { days, from: "2026-10-29", to: "2026-11-27" },
    kpis: {
      openInquiries: 3,
      inquiries: { current: 12, previous: 8 },
      replies: { current: 9, previous: 5 },
      medianReplyHours: 6.5,
      resumeVisitors: { current: 4, previous: 2 },
      pendingChanges: 2,
      lastRelease: {
        id: 7,
        status: "live",
        finishedAt: "2026-11-26T10:00:00Z",
      },
      deniedEvents: { current: 1, previous: 0 },
      teamMembers: 2,
    },
    series: {
      inquiries: series(days, (i) => (i * 7) % 4),
      replies: series(days, (i) => (i * 5) % 3),
      resumeVisitors: series(days, (i) =>
        i % 6 === 0 ? 2 : i % 4 === 0 ? 1 : 0,
      ),
      adminActions: series(days, (i) => (i * 3) % 7),
    },
    recent: {
      inquiries: [
        {
          id: "q1",
          name: "Ada Lovelace",
          createdAt: "2026-11-26T10:00:00Z",
          replied: false,
        },
        {
          id: "q2",
          name: "Grace Hopper",
          createdAt: "2026-11-25T10:00:00Z",
          replied: true,
        },
      ],
      activity: [
        {
          at: "2026-11-26T11:00:00Z",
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
}

async function stubApi(page: Page, requested: number[], failFirst = false) {
  let failed = false;
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/admin/me")
        return route.fulfill({
          json: { role: "owner", canPublish: true, permissions: OWNER_PERMS },
        });
      if (url.pathname === "/api/admin/summary")
        return route.fulfill({ json: { openInquiries: 3 } });
      if (url.pathname === "/api/admin/insights") {
        if (failFirst && !failed) {
          failed = true;
          return route.fulfill({ status: 500, json: {} });
        }
        const days = Number(url.searchParams.get("days") ?? 30);
        requested.push(days);
        return route.fulfill({ json: insights(days) });
      }
      if (url.pathname === "/api/health")
        return route.fulfill({ json: { status: "UP" } });
      return route.fulfill({ json: {} });
    },
  );
}

test.describe("admin dashboard", () => {
  test.use({ serviceWorkers: "block" });

  test("renders KPIs, switches range, and is accessible", async ({ page }) => {
    const requested: number[] = [];
    await stubAuth0(page);
    await stubApi(page, requested);
    await page.goto("/admin");
    await expect(
      page.getByText("Open inquiries", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Up 50%")).toBeVisible();
    expect(requested).toEqual([30]);

    await page.getByRole("button", { name: "7d" }).click();
    await expect(page).toHaveURL(/range=7/);
    await expect.poll(() => requested.at(-1)).toBe(7);

    await page.getByRole("button", { name: "Show data table" }).first().click();
    await expect(page.getByRole("table").first()).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test("chart points are reachable by keyboard and show a tooltip", async ({
    page,
  }) => {
    await stubAuth0(page);
    await stubApi(page, []);
    await page.goto("/admin");
    const first = page.locator("svg [data-idx='0']").first();
    await first.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".dash-tip").first()).toBeVisible();
  });

  test("shows an error with retry", async ({ page }) => {
    await stubAuth0(page);
    await stubApi(page, [], true);
    await page.goto("/admin");
    await expect(page.getByRole("alert")).toContainText("Could not load");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(
      page.getByText("Open inquiries", { exact: true }),
    ).toBeVisible();
  });

  for (const [name, width, height] of [
    ["1440", 1440, 900],
    ["375", 375, 812],
  ] as const) {
    test(`no horizontal overflow, screenshot at ${name}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await stubAuth0(page);
      await stubApi(page, []);
      await page.goto("/admin");
      await expect(
        page.getByText("Open inquiries", { exact: true }),
      ).toBeVisible();
      await expect(page.locator(".dash-skel")).toHaveCount(0);
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.screenshot({
        path: `${SHOTS}/admin-dashboard-${name}.png`,
        fullPage: true,
      });
    });
  }
});
