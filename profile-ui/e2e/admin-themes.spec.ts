import { readdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { OWNER_PERMS, stubAuth0 } from "./admin-helpers";

/** A stand-in for the backend: one stored document, shared by the admin and public reads. */
async function stubApi(page: Page) {
  const state: { site: { version: number } | null; saves: unknown[] } = {
    site: null,
    saves: [],
  };
  await page.context().route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/api/admin/me")
        return route.fulfill({
          json: { role: "owner", canPublish: true, permissions: OWNER_PERMS },
        });
      if (pathname.endsWith("/appearance")) {
        if (route.request().method() === "PUT") {
          state.saves.push(route.request().postDataJSON());
          state.site = {
            ...route.request().postDataJSON(),
            version: 1000 + state.saves.length,
          };
        }
        return state.site
          ? route.fulfill({ json: state.site })
          : route.fulfill({ status: 204 });
      }
      return route.fulfill({ json: {} });
    },
  );
  await page.unroute("**/api/appearance");
  return state;
}

const paradigmOf = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset.paradigm);

test.use({ serviceWorkers: "block" });

test("switching the theme in the admin changes the whole site at once", async ({
  page,
  context,
}) => {
  await stubAuth0(page);
  const api = await stubApi(page);
  // The owner once picked a look on the public site; the new default must still show.
  const site = await context.newPage();
  await site.goto("/");
  await site.evaluate(() =>
    localStorage.setItem("portfolio-paradigm", "boxes"),
  );
  await site.reload();
  await expect.poll(() => paradigmOf(site)).toBe("boxes");

  await page.goto("/admin/settings/themes");
  await expect(page.getByText("Visitors see Original today.")).toBeVisible();
  await page.getByRole("radio", { name: "Transit Map" }).check();
  await expect(page.getByText("After you go live: Transit Map.")).toBeVisible();
  expect(await paradigmOf(page)).not.toBe("transit"); // Choosing is not publishing.
  await page.getByRole("button", { name: "Go live" }).click();

  await expect(page.getByText(/Live now: Transit Map/)).toBeVisible();
  await expect.poll(() => paradigmOf(page)).toBe("transit"); // The admin itself.
  await expect.poll(() => paradigmOf(site)).toBe("transit"); // An open public tab.
  expect(api.saves).toHaveLength(1);

  // The next visit starts in the new look, before the app or the network has a say.
  await context.route("**/api/appearance", (route) => route.abort());
  await context.route(/\/assets\/index-[^/]+\.js$/, (route) => route.abort());
  await site.goto("/about/", { waitUntil: "commit" });
  await site.waitForSelector("h1");
  if (process.env.PLAYWRIGHT_TEST_BUILD)
    expect(await paradigmOf(site)).toBe("transit");
});

test("a new visitor's open page follows the owner's settings", async ({
  page,
}) => {
  const api = await stubApi(page);
  api.site = {
    version: 5,
    enabled: true,
    defaultLook: "standard",
    entries: [
      {
        id: "now",
        enabled: true,
        from: "2000-01-01",
        to: "2000-12-31",
        repeat: "yearly",
        season: "snow",
      },
    ],
  } as never;
  await page.goto("/");
  await expect.poll(() => paradigmOf(page)).toBe("standard");
  await expect(page.locator("html")).toHaveAttribute("data-season", "snow");
});

test("the schedule can be edited, and mistakes cannot go live", async ({
  page,
}) => {
  await stubAuth0(page);
  const api = await stubApi(page);
  await page.goto("/admin/settings/themes");
  await page.getByRole("button", { name: "Add date range" }).click();
  const row = page.getByRole("listitem", { name: "Date range 3" });
  const live = page.getByRole("button", { name: "Go live" });
  await expect(row.getByRole("alert")).toHaveText("Pick a theme or a season.");
  await expect(live).toBeDisabled();

  await row.getByLabel("Theme").selectOption({ label: "Teletext" });
  await row.getByLabel("Season").selectOption({ label: "Snow" });
  await expect(row.getByText("On, running today")).toBeVisible();
  await expect(
    page.getByText("After you go live: Teletext with Snow."),
  ).toBeVisible();
  await row.getByLabel("To", { exact: true }).fill("2001-01-01");
  await expect(row.getByRole("alert")).toContainText("before the start");
  await row.getByLabel("Every year").check();
  await row.getByRole("button", { name: "Move date range 3 up" }).click();
  await live.click();
  await expect(page.getByText(/^Live now/)).toBeVisible();
  const [saved] = api.saves as { entries: Record<string, unknown>[] }[];
  expect(saved.entries[1]).toMatchObject({
    look: "teletext",
    season: "snow",
    to: "2001-01-01",
    repeat: "yearly",
    enabled: true,
  });
});

const LOOKS = readdirSync("src/admin/themes/shots").map((file) =>
  file.replace(".webp", ""),
);

// The admin wears the live theme too, so it must stay usable in each of them.
for (const look of LOOKS)
  for (const [name, width, scheme] of [
    ["desktop light", 1440, "light"],
    ["phone dark", 390, "dark"],
  ] as const)
    test(`the Themes page is accessible and fits in ${look}: ${name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.addInitScript(
        (id) => localStorage.setItem("portfolio-paradigm", id),
        look,
      );
      await stubAuth0(page);
      await stubApi(page);
      await page.goto("/admin/settings/themes");
      await page.getByRole("radio", { name: "Box Wall" }).check();
      expect(await paradigmOf(page)).toBe(look);
      if (process.env.SHOTS)
        await page.screenshot({
          path: `${process.env.SHOTS}/admin-${look}-${width}.png`,
        });
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual(
        [],
      );
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
    });
