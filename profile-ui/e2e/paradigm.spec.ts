import { test, expect, type Page, type ConsoleMessage } from "./fixtures";
import {
  appearanceDialog,
  openAppearance,
  pickStyle,
} from "./appearance-helpers";

/** Studio / Experience mode (Aether) gate: starts pinned to Studio, the default design. */
test.use({ paradigm: "studio" });

const ROUTES = [
  "/",
  "/about",
  "/work",
  "/work/retail-ecommerce-storefront",
  "/contact",
  "/privacy",
  "/accessibility",
  "/termsconditions",
];

function trackConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg: ConsoleMessage) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

const experience = (page: Page) =>
  appearanceDialog(page).getByRole("switch", { name: "Experience mode" });

async function paradigmState(page: Page) {
  return page.evaluate(() => ({
    attr: document.documentElement.dataset.paradigm ?? null,
    stored: localStorage.getItem("portfolio-paradigm"),
  }));
}

async function settle(page: Page) {
  // Wait for any in-flight view transition / portal marker to clear.
  await page.waitForFunction(
    () =>
      !document.documentElement.hasAttribute("data-paradigm-transition") &&
      !document.documentElement.hasAttribute("data-route-transition"),
    undefined,
    { timeout: 5000 },
  );
}

test.describe("Experience mode toggle (desktop)", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("toggle, persistence, focus", async ({ page }) => {
    const errors = trackConsole(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute(
      "data-paradigm",
      "studio",
    );
    await expect(
      page.locator("[data-appearance-trigger]:visible").first(),
    ).toBeVisible();

    await openAppearance(page);
    await experience(page).focus();
    await experience(page).click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-paradigm",
      "aether",
    );
    await settle(page);
    await expect(
      page.getByRole("region", { name: "Page frame and site controls" }),
    ).toBeVisible();
    await expect(experience(page)).toHaveAttribute("aria-checked", "true");
    await expect(experience(page)).toBeFocused();

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute(
      "data-paradigm",
      "aether",
    );

    await pickStyle(page, "studio");
    await expect(page.locator("html")).toHaveAttribute(
      "data-paradigm",
      "studio",
    );
    await settle(page);
    await expect(
      page.locator("[data-appearance-trigger]:visible").first(),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Page frame and site controls" }),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("rapid toggling stays consistent", async ({ page }) => {
    const errors = trackConsole(page);
    await page.goto("/");
    await openAppearance(page);
    for (let i = 0; i < 10; i++) {
      await experience(page).click({ delay: 0 });
    }
    await settle(page);
    await page.waitForTimeout(200);
    let s = await paradigmState(page);
    expect(s.attr).toBe("studio"); // even number of toggles
    expect(s.stored).toBeNull(); // Off means "whatever the site shows", not a saved look.
    await expect(experience(page)).toHaveAttribute("aria-checked", "false");
    await experience(page).click();
    await settle(page);
    s = await paradigmState(page);
    expect(s.attr).toBe("aether");
    expect(s.stored).toBe("aether");
    await expect(experience(page)).toHaveAttribute("aria-checked", "true");
    expect(errors).toEqual([]);
  });

  for (const paradigm of ["studio", "aether"] as const) {
    test(`all public routes in ${paradigm}: no errors, header persists`, async ({
      page,
    }) => {
      const errors = trackConsole(page);
      await page.addInitScript((p) => {
        localStorage.setItem("portfolio-paradigm", p);
      }, paradigm);
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute(
        "data-paradigm",
        paradigm,
      );
      // The static boot loader can set data-paradigm before React replaces the
      // prerendered DOM; tag the header only once the app has mounted.
      await page.waitForFunction(() =>
        Object.keys(document.getElementById("root")!).some((k) =>
          k.startsWith("__reactContainer"),
        ),
      );
      await page.evaluate(() => {
        (
          document.querySelector("header.studio-header") as HTMLElement
        ).dataset.e2eTag = "persist";
      });
      for (const route of ROUTES.slice(1).concat("/")) {
        // Client-side navigation through the router (same path as PrefetchLink).
        const link = page.locator(`a[href="${route}"]:visible`).first();
        if (await link.count()) {
          await link.click();
        } else {
          await page.evaluate((r) => {
            history.pushState({}, "", r);
            dispatchEvent(new PopStateEvent("popstate"));
          }, route);
        }
        await expect(page).toHaveURL(
          new RegExp(`${route.replace(/\//g, "\\/")}$`),
        );
        await settle(page);
        await expect(page.locator("main#main-content")).not.toBeEmpty();
        expect(
          await page.evaluate(
            () =>
              (
                document.querySelector(
                  "header.studio-header",
                ) as HTMLElement | null
              )?.dataset.e2eTag,
          ),
          `header remounted on ${route}`,
        ).toBe("persist");
        expect(
          await page.evaluate(() => document.documentElement.dataset.paradigm),
        ).toBe(paradigm);
      }
      expect(errors).toEqual([]);
    });
  }
});

test.describe("reduced motion", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("toggle applies instantly without view transition", async ({ page }) => {
    const errors = trackConsole(page);
    await page.goto("/");
    await openAppearance(page);
    await experience(page).click();
    // Synchronous path: attribute present immediately, no portal marker.
    const s = await page.evaluate(() => ({
      p: document.documentElement.dataset.paradigm,
      vt: document.documentElement.hasAttribute("data-paradigm-transition"),
    }));
    expect(s).toEqual({ p: "aether", vt: false });
    await experience(page).click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-paradigm",
      "studio",
    );
    expect(errors).toEqual([]);
  });
});

test.describe("mobile 390x844", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });

  test("appearance trigger reachable and Experience mode usable", async ({
    page,
  }) => {
    const errors = trackConsole(page);
    await page.goto("/");
    const trigger = page.locator("[data-appearance-trigger]:visible").first();
    await expect(trigger).toBeVisible();
    const box = await trigger.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await trigger.tap();
    await experience(page).tap();
    await expect(page.locator("html")).toHaveAttribute(
      "data-paradigm",
      "aether",
    );
    await settle(page);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await experience(page).tap();
    await expect(page.locator("html")).toHaveAttribute(
      "data-paradigm",
      "studio",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
});
