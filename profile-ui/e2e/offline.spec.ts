import { existsSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { test, expect } from "./fixtures";

test.skip(!process.env.PLAYWRIGHT_TEST_BUILD, "needs a production build");

test("the background download holds only what every visitor needs", () => {
  const files = [
    ...new Set(
      [...readFileSync("dist/sw.js", "utf8").matchAll(/url:"([^"]+)"/g)].map(
        (match) => match[1],
      ),
    ),
  ].filter((file) => existsSync(`dist/${file}`));
  expect(files.filter((file) => /look-|aether|Admin/i.test(file))).toEqual([]);
  const bytes = files.reduce(
    (sum, file) =>
      sum +
      (/\.(woff2|png)$/.test(file)
        ? statSync(`dist/${file}`).size
        : gzipSync(readFileSync(`dist/${file}`)).length),
    0,
  );
  // Free hosting allows about 360 MB a day; every kilobyte here is paid per new visitor.
  expect(bytes / 1024).toBeLessThan(420);
});

for (const look of ["studio", "transit"])
  test(`a returning visitor can read the site offline in ${look}`, async ({
    page,
    context,
  }) => {
    await page.addInitScript(
      (id) => localStorage.setItem("portfolio-paradigm", id),
      look,
    );
    await page.goto("/");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));
    await page.reload(); // Now served through the service worker.
    await expect
      .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
      .toBe(true);
    await page.goto("/about/");
    await page.waitForLoadState("networkidle");
    // The browser's own cache must not be what saves us.
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.clearBrowserCache");
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-paradigm", look);
    if (look === "transit")
      expect(
        await page.evaluate(() =>
          [...document.styleSheets].some((sheet) =>
            sheet.href?.includes("look-transit"),
          ),
        ),
      ).toBe(true);
  });
