import { test, expect } from "./fixtures";
import AxeBuilder from "@axe-core/playwright";
import { OWNER_PERMS, stubAuth0 } from "./admin-helpers";

const NAMES = ["LCP", "INP", "CLS", "FCP", "TTFB"];

function health(days: number) {
  return {
    days,
    vitals: NAMES.map((name, i) => ({
      name,
      p75: name === "CLS" ? 0.05 : 500 + i * 100,
      samples: 40 + i,
      goodShare: 0.9,
      byPath: [{ path: "/", p75: 400, samples: 20 }],
    })),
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
}

test.describe("admin site health", () => {
  test.use({ serviceWorkers: "block" });

  test("shows speed and errors, switches period, and is accessible", async ({
    page,
  }) => {
    const requested: number[] = [];
    await stubAuth0(page);
    await page.route(
      (url) => url.pathname.startsWith("/api/"),
      async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname === "/api/admin/me")
          return route.fulfill({
            json: { role: "owner", canPublish: true, permissions: OWNER_PERMS },
          });
        if (url.pathname === "/api/admin/summary")
          return route.fulfill({ json: { openInquiries: 0 } });
        if (url.pathname === "/api/admin/health") {
          const days = Number(url.searchParams.get("days") ?? 7);
          requested.push(days);
          return route.fulfill({ json: health(days) });
        }
        return route.fulfill({ json: {} });
      },
    );
    await page.goto("/admin/health");
    await expect(
      page.getByRole("heading", { level: 1, name: "Site health" }),
    ).toBeVisible();
    await expect(page.getByText("TypeError: x is undefined")).toBeVisible();
    await expect(page.getByText("NullPointerException")).toBeVisible();
    expect(requested).toEqual([7]);

    await page.getByRole("button", { name: "28 days" }).click();
    await expect.poll(() => requested.at(-1)).toBe(28);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
