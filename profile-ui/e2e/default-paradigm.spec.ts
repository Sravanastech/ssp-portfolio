import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect, type Page } from "./fixtures";
import { openAppearance, pickStyle } from "./appearance-helpers";

const paradigmOf = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset.paradigm);

test.describe("Studio is the default design", () => {
  test("no stored choice renders Studio and leaves storage untouched", async ({
    page,
  }) => {
    await page.goto("/");
    expect(await paradigmOf(page)).toBe("studio");
    await expect(
      page.getByRole("region", { name: "Page frame and site controls" }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(() => localStorage.getItem("portfolio-paradigm")),
    ).toBeNull();
  });

  for (const stored of ["bogus", "kinetic"]) {
    test(`a stored ${stored} value falls back to Studio`, async ({ page }) => {
      await page.addInitScript(
        (value) => localStorage.setItem("portfolio-paradigm", value),
        stored,
      );
      await page.goto("/");
      expect(await paradigmOf(page)).toBe("studio");
    });
  }

  test("a stored aether choice (Experience mode) is respected across reloads", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("portfolio-paradigm", "aether"),
    );
    await page.goto("/");
    await expect.poll(() => paradigmOf(page)).toBe("aether");
    await expect(
      page.getByRole("region", { name: "Page frame and site controls" }),
    ).toBeVisible();
    await page.reload();
    expect(await paradigmOf(page)).toBe("aether");
  });

  test("Studio stays unaffected by the Aether stylesheet", async ({ page }) => {
    await page.goto("/");
    expect(await paradigmOf(page)).toBe("studio");
    // Studio chrome keeps its own surface; Aether tokens must not leak in.
    const tokens = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return {
        bgPrimary: style.getPropertyValue("--bg-primary").trim(),
        fuiTheme: document.documentElement.dataset.fuiTheme ?? null,
      };
    });
    expect(tokens).toEqual({ bgPrimary: "", fuiTheme: null });
    await expect(page.locator(".studio-container").first()).toBeVisible();
  });

  test("Reset to defaults returns to Studio", async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem("portfolio-paradigm", "aether"),
    );
    await page.goto("/");
    await expect.poll(() => paradigmOf(page)).toBe("aether");
    const dialog = await openAppearance(page);
    await dialog.getByRole("button", { name: "Reset to defaults" }).click();
    await expect(
      dialog.getByRole("switch", { name: "Experience mode" }),
    ).toHaveAttribute("aria-checked", "false");
    await expect.poll(() => paradigmOf(page)).toBe("studio");
  });

  test("turning Experience mode on persists and survives a reload", async ({
    page,
  }) => {
    await page.goto("/");
    await pickStyle(page, "aether");
    await expect.poll(() => paradigmOf(page)).toBe("aether");
    await page.reload();
    expect(await paradigmOf(page)).toBe("aether");
  });
});

test.describe("Experience mode (Aether)", () => {
  test.use({ paradigm: "aether" });

  test("first-time visitors get the intro once per session", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("[data-boot]").first()).toHaveAttribute(
      "data-boot",
      "full",
    );
    await page.reload();
    await expect(page.locator("[data-boot]").first()).toHaveAttribute(
      "data-boot",
      "quick",
    );
  });

  test("reduced motion skips the full intro", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("[data-boot]").first()).toHaveAttribute(
      "data-boot",
      "quick",
    );
  });

  test("shows no fake telemetry and the hero deciphers into the real headline", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText(/SYS\.NOMINAL|60FPS|SCROLL \/\//i)).toHaveCount(
      0,
    );
    await expect(page.locator(".fui-hud-clock")).toHaveCount(0);
    const title = page.locator(".fui-hero-title").first();
    await expect(title).toBeVisible();
    await expect(title).not.toHaveText("");
    await expect(
      page.getByRole("button", { name: /replay intro/i }),
    ).toBeVisible();
  });
});

test.describe("prerendered HTML", () => {
  const dist = (file: string) => resolve("dist", file);

  test("pages ship data-paradigm=studio and no Aether stylesheet link", () => {
    test.skip(!process.env.PLAYWRIGHT_TEST_BUILD, "needs a production build");
    for (const file of ["index.html", "about/index.html", "404.html"]) {
      const html = readFileSync(dist(file), "utf8");
      expect(html, file).toMatch(/<html[^>]*data-paradigm="studio"/);
      expect(html, file).not.toMatch(/aether-cinematic-[\w-]+\.css/);
      expect(html, file).toMatch(/<h1[\s>]/);
    }
  });

  test("first paint is Studio with JavaScript disabled", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    expect(await paradigmOf(page)).toBe("studio");
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.locator(".studio-container").first()).toBeVisible();
    await context.close();
  });
});
