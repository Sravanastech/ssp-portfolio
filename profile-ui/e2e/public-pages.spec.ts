import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "./fixtures";

test.use({ paradigm: "studio" });

test.describe("accessibility statement", () => {
  test("is linked from the footer and has one h1", async ({ page }) => {
    await page.goto("/");
    await page
      .getByRole("navigation", { name: "Legal" })
      .getByRole("link", { name: "Accessibility" })
      .click();
    await expect(page).toHaveURL(/\/accessibility\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Accessibility statement",
    );
    await expect(
      page.getByRole("link", { name: "send me a message" }),
    ).toHaveAttribute("href", "/contact/");
  });
});

test.describe("404 page", () => {
  test("is friendly and links to Home, Work and Contact", async ({ page }) => {
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "That page isn't here.",
    );
    const nav = page.getByRole("navigation", { name: "Where to go next" });
    await expect(nav.getByRole("link")).toHaveText(["Home", "Work", "Contact"]);
  });
});

test.describe("human signals", () => {
  test("serves humans.txt and security.txt without personal contact details", async ({
    request,
  }) => {
    const humans = await request.get("/humans.txt");
    expect(humans.ok()).toBe(true);
    const security = await request.get("/.well-known/security.txt");
    expect(security.ok()).toBe(true);
    const text = await security.text();
    expect(text).toContain("Contact: https://sravanasparimi.com/contact/");
    expect(text).toMatch(/^Expires: \d{4}-\d{2}-\d{2}T/m);
    for (const body of [await humans.text(), text])
      expect(body).not.toMatch(/@[a-z0-9-]+\.[a-z]/i);
  });
});

test.describe("per-page Open Graph images", () => {
  test.skip(!process.env.PLAYWRIGHT_TEST_BUILD, "needs a production build");

  const pages: [string, string][] = [
    ["index.html", "/og/home.png"],
    ["about/index.html", "/og/about.png"],
    ["accessibility/index.html", "/og/accessibility.png"],
    ["work/this-site/index.html", "/og/work-this-site.png"],
  ];

  for (const [file, image] of pages) {
    test(`${file} names its own card`, async ({ request }) => {
      const html = readFileSync(resolve("dist", file), "utf8");
      const url = `https://sravanasparimi.com${image}`;
      expect(html).toContain(`property="og:image" content="${url}"`);
      expect(html).toContain(`name="twitter:image" content="${url}"`);
      expect(html).toMatch(/property="og:image:width" content="1200"/);
      expect(html).toMatch(/property="og:image:height" content="630"/);
      expect(html).toMatch(/property="og:image:alt" content="[^"]+"/);
      const response = await request.get(image);
      expect(response.ok()).toBe(true);
      expect(response.headers()["content-type"]).toContain("image/png");
      expect((await response.body()).length).toBeLessThan(60 * 1024);
    });
  }
});
