import { describe, expect, it } from "vitest";
import { caseStudies } from "../caseStudies";
import { ogCard } from "../ogCards";
import { profile } from "../profile";
import { publicMetadata } from "../siteSettings";

const content = { profile, caseStudies, seo: publicMetadata };

describe("ogCard", () => {
  it("covers every indexable route with a title and a line", () => {
    const routes = [
      ...Object.keys(publicMetadata),
      ...caseStudies.map((study) => `/work/${study.slug ?? study.id}`),
    ];
    for (const route of routes) {
      const card = ogCard(route, content);
      expect(card.title.length, route).toBeGreaterThan(0);
      expect(card.line.length, route).toBeGreaterThan(0);
    }
  });

  it("uses the case study name and summary for project pages", () => {
    const study = caseStudies.find((item) => item.slug === "this-site")!;
    expect(ogCard("/work/this-site/", content)).toEqual({
      title: study.name,
      line: study.summary,
    });
  });

  it("has a card for the accessibility statement", () => {
    expect(ogCard("/accessibility", content).title).toBe(
      "Accessibility statement",
    );
  });
});
