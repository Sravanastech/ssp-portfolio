import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "./fixtures";

/**
 * Gate for every look beyond Studio and Aether. Looks are found by folder, so a new one is
 * covered as soon as it exists. LOOK=<id> limits the run to one look while building it.
 */
const LOOKS = readdirSync("src/looks").filter(
  (id) =>
    existsSync(`src/looks/${id}/look-${id}.tsx`) &&
    (!process.env.LOOK || process.env.LOOK === id),
);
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

/** What must be identical in every look: title, headings, links and body copy. */
const contentOf = (page: Page) =>
  page.evaluate(() => {
    const clean = (text: string | null) =>
      (text ?? "").replace(/\s+/g, " ").trim();
    const all = (selector: string) => [
      ...document.querySelectorAll<HTMLElement>(selector),
    ];
    return {
      title: document.title,
      headings: all("main :is(h1, h2, h3)").map((h) => clean(h.textContent)),
      // The bot check reports its loading state here; when it appears is up to the network.
      copy: all("main p")
        .map((p) => clean(p.textContent))
        .filter((text) => !/^Loading verification/.test(text)),
      links: all(":is(header, main, footer) a[href]").map(
        (a) => new URL(a.getAttribute("href")!, location.href).pathname,
      ),
    };
  });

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

    test("keeps every heading, paragraph and link of the shared page", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const route of ROUTES) {
        const read = async (id: string) => {
          await page.goto(`${route}?look=${id}`);
          await expect(page.locator("h1").first()).toBeVisible();
          return contentOf(page);
        };
        const shared = await read("studio");
        const own = await read(look);
        expect(own.title, route).toBe(shared.title);
        for (const part of ["headings", "copy", "links"] as const)
          expect(own[part], `${route} ${part}`).toEqual(
            expect.arrayContaining(shared[part]),
          );
      }
    });

    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ])
      test(`first screen at ${width}px shows name, role and the way in`, async ({
        page,
      }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.setViewportSize({ width, height });
        await page.goto(`/?look=${look}`);
        const hero = page.locator(".studio-hero-copy");
        for (const part of [
          hero.locator(".studio-hero-h1-name"),
          hero.locator("h1"),
          hero.locator(".studio-hero-name"),
          hero.locator(".studio-button-light"),
        ])
          await expect(part).toBeInViewport({ ratio: 0.99 });
      });

    test("the signature plays once, quickly, and leaves no trace", async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(() => {
        const log = { plays: 0, start: 0, end: 0, shift: 0 };
        Object.assign(window, { signatureLog: log });
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries())
            log.shift += (entry as unknown as { value: number }).value;
        }).observe({ type: "layout-shift", buffered: true });
        let playing = false;
        new MutationObserver(() => {
          const now = !!document.querySelector("[data-signature]");
          if (now === playing) return;
          playing = now;
          if (now) {
            log.plays += 1;
            log.start = performance.now();
          } else log.end = performance.now();
        }).observe(document, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["data-signature"],
        });
      });
      await page.goto(`/?look=${look}`);
      const before = await page.locator("main h1").innerText();
      await page.waitForTimeout(3000);
      const heading = page.locator("main h1");
      expect(await heading.innerText()).toBe(before);
      expect(await heading.getAttribute("style")).toBeFalsy();
      expect(await heading.getAttribute("aria-label")).toBeNull();
      const log = await page.evaluate(
        () =>
          (
            window as unknown as {
              signatureLog: Record<"plays" | "start" | "end" | "shift", number>;
            }
          ).signatureLog,
      );
      expect(log.plays).toBe(1);
      // 1.6 s by design, plus room for a busy test machine.
      expect(log.end - log.start).toBeGreaterThan(300);
      expect(log.end - log.start).toBeLessThan(2000);
      expect(log.shift).toBeLessThan(0.05);
      expect(errors).toEqual([]);
    });

    test("leaving mid-animation cleans up", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`/?look=${look}`);
      await page.locator("[data-signature]").first().waitFor({
        state: "attached",
      });
      await page
        .locator("header")
        .getByRole("link", { name: "About", exact: true })
        .click();
      await expect(page).toHaveURL(/\/about/);
      await page.waitForTimeout(2600);
      await expect(page.locator("[data-signature]")).toHaveCount(0);
      expect(errors).toEqual([]);
    });

    test("nothing plays when motion is reduced", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`/?look=${look}`);
      await page.waitForTimeout(500);
      await expect(page.locator("[data-signature]")).toHaveCount(0);
      // Shared CSS collapses durations to about zero instead of removing animations.
      const running = await page.evaluate(
        () =>
          document
            .getAnimations()
            .filter((a) => Number(a.effect?.getTiming().duration) > 20).length,
      );
      expect(running).toBe(0);
    });

    test("stays inside its download budget", () => {
      test.skip(!process.env.PLAYWRIGHT_TEST_BUILD, "needs a production build");
      const files = readdirSync("dist/assets").filter((file) =>
        file.startsWith(`look-${look}-`),
      );
      for (const type of [".css", ".js"]) {
        const file = files.find((name) => name.endsWith(type));
        expect(file, `${look} ${type}`).toBeTruthy();
        const size = gzipSync(readFileSync(join("dist/assets", file!))).length;
        expect(size, `${file} gzip bytes`).toBeLessThan(25_000);
      }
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
