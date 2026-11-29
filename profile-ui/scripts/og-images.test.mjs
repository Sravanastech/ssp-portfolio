// @vitest-environment node
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  OG_MAX_BYTES,
  buildOgSvg,
  layoutTitle,
  ogImageName,
  ogImagePath,
  renderOgImages,
  wrapText,
} from "./og-images.mjs";

describe("og images", () => {
  it("names a card per route", () => {
    expect(ogImageName("/")).toBe("home.png");
    expect(ogImageName("/about")).toBe("about.png");
    expect(ogImageName("/work/this-site/")).toBe("work-this-site.png");
    expect(ogImagePath("/accessibility")).toBe("/og/accessibility.png");
  });

  it("wraps words greedily and keeps an over-long word whole", () => {
    expect(wrapText("one two three", 7)).toEqual(["one two", "three"]);
    expect(wrapText("supercalifragilistic a", 5)).toEqual([
      "supercalifragilistic",
      "a",
    ]);
  });

  it("shrinks long titles to at most four lines", () => {
    const short = layoutTitle("Selected work");
    const long = layoutTitle(
      "This portfolio: an admin, CMS and publishing pipeline on a $0 budget",
    );
    expect(short.size).toBeGreaterThan(long.size);
    expect(long.lines.length).toBeLessThanOrEqual(4);
  });

  it("escapes text and contains no image element", () => {
    const svg = buildOgSvg({ title: "A & B <c>", line: 'say "hi"' });
    expect(svg).toContain("A &amp; B &lt;c&gt;");
    expect(svg).not.toContain("<image");
    expect(svg).toContain("Sravana S Parimi");
  });

  it("renders 1200x630 PNGs within the size budget", async () => {
    const dist = await mkdtemp(join(tmpdir(), "og-test-"));
    try {
      const sizes = await renderOgImages(dist, [
        {
          route: "/",
          title: "Full stack engineer. Technical lead.",
          line: "x",
        },
        {
          route: "/work/this-site",
          title:
            "This portfolio: an admin, CMS and publishing pipeline on a $0 budget",
          line: "The portfolio you are reading, and the admin console and publishing pipeline behind it.",
        },
      ]);
      for (const bytes of Object.values(sizes))
        expect(bytes).toBeLessThan(OG_MAX_BYTES);
      const meta = await sharp(
        await readFile(join(dist, "og", "home.png")),
      ).metadata();
      expect([meta.width, meta.height]).toEqual([1200, 630]);
    } finally {
      await rm(dist, { recursive: true, force: true });
    }
  });
});
