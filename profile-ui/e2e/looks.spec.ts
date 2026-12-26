import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "./fixtures";

/** Gate for every look beyond Studio and Aether. Add a new look's id here. */
const LOOKS = ["pattern"];
const ROUTES = [
  "/",
  "/work",
  "/work/this-site",
  "/about",
  "/contact",
  "/resume",
  "/privacy",
  "/accessibility",
  "/termsconditions",
  "/not-a-page",
];
const TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

const lookOf = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset.paradigm);

async function violations(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return result.violations.map(
    (v) =>
      `${v.id} (${v.nodes.length}) ${v.nodes
        .slice(0, 3)
        .map((node) => node.target.join(" "))
        .join(" ; ")}`,
  );
}

for (const look of LOOKS) {
  test.describe(`${look} look`, () => {
    test.describe("still", () => {
      test.use({ reducedMotion: "reduce" });

      for (const route of ROUTES)
        test(`${route}: accessible in light, dark and every season`, async ({
          page,
        }) => {
          const errors: string[] = [];
          page.on("pageerror", (error) => errors.push(error.message));
          for (const [colorScheme, season] of [
            ["light", "none"],
            ["dark", "none"],
            ["light", "snow"],
            ["dark", "evergreen"],
            ["light", "blossom"],
          ] as const) {
            await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
            await page.goto(`${route}?look=${look}&season=${season}`);
            await expect(page.locator("h1").first()).toBeVisible();
            expect(await lookOf(page)).toBe(look);
            expect(await violations(page), `${colorScheme} ${season}`).toEqual(
              [],
            );
          }
          expect(errors).toEqual([]);
        });

      test("no page scrolls sideways at any width", async ({ page }) => {
        for (const route of ROUTES) {
          await page.goto(`${route}?look=${look}`);
          for (const width of [320, 390, 768, 1024, 1440, 1920]) {
            await page.setViewportSize({ width, height: 900 });
            // Polled: a resize needs a frame or two before the new layout settles.
            await expect
              .poll(
                () =>
                  page.evaluate(
                    () =>
                      document.documentElement.scrollWidth -
                      document.documentElement.clientWidth,
                  ),
                { message: `${route} at ${width}`, timeout: 1500 },
              )
              .toBeLessThanOrEqual(0);
          }
        }
      });
    });

    test("is applied before the app bundle runs", async ({ page }) => {
      await page.route(/\/assets\/index-[^/]+\.js$/, (route) => route.abort());
      await page.goto(`/?look=${look}&season=snow`, { waitUntil: "commit" });
      await page.waitForLoadState("load");
      expect(await lookOf(page)).toBe(look);
      const state = await page.evaluate((id) => {
        const sheet = [...document.styleSheets].find((item) =>
          item.href?.includes(`/look-${id}-`),
        );
        return {
          styled: !!sheet,
          season: document.documentElement.dataset.season,
        };
      }, look);
      expect(state).toEqual({ styled: true, season: "snow" });
    });

    test("the signature leaves the heading exactly as it was", async ({
      page,
    }) => {
      await page.goto(`/?look=${look}`);
      await page.waitForTimeout(2200);
      const heading = page.locator("main h1");
      await expect(heading).toHaveText(/Full stack engineer/);
      expect(await heading.getAttribute("style")).toBeFalsy();
      await expect(page.locator(".ps-trace")).toHaveCount(0);
    });
  });
}

test("Studio visitors never download another look", async ({ page }) => {
  const requested: string[] = [];
  page.on("request", (request) => requested.push(request.url()));
  await page.goto("/");
  await page.waitForLoadState("load");
  expect(requested.filter((url) => /\/look-|SeasonLayer/.test(url))).toEqual(
    [],
  );
});
