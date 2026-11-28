// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { bundledContent } from "@/content/siteContentContext";
import { contentHash, contentLedger, pageSlice } from "@/data/contentDates";
import { projectSlug } from "@/data/siteSettings";

const seedPath = resolve(
  __dirname,
  "../../../../profile-backend/src/main/resources/seed/portfolio.json",
);

describe("bundled content vs the Flyway V16 seed", () => {
  it("seed equals the bundled content (regenerate: node scripts/export-portfolio.mjs)", () => {
    const seed = JSON.parse(readFileSync(seedPath, "utf8"));
    const bundled = JSON.parse(
      JSON.stringify({
        ...bundledContent,
        experiences: bundledContent.experiences.map((x, i) => ({
          id: `experience-${i + 1}`,
          ...x,
        })),
      }),
    );
    expect(seed).toEqual(bundled);
  });
});

describe("content date ledger", () => {
  const routes = [
    ...Object.keys(bundledContent.seo),
    ...bundledContent.caseStudies.map((s) => `/work/${projectSlug(s)}`),
  ];
  it("has an up-to-date entry for every page (node scripts/update-content-dates.mjs)", () => {
    for (const route of routes) {
      expect(contentLedger[route], route).toBeDefined();
      expect(contentLedger[route].hash, route).toBe(
        contentHash(pageSlice(route, bundledContent, projectSlug)),
      );
      expect(contentLedger[route].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
