import { describe, expect, it } from "vitest";
import { staticContent, withRelease } from "./siteContentContext";

describe("withRelease", () => {
  it("returns the bundled content when there is no release", () => {
    expect(withRelease(staticContent, undefined)).toBe(staticContent);
  });

  it("lets the release replace the keys it carries and keeps the rest", () => {
    const merged = withRelease(staticContent, {
      profile: { ...staticContent.profile, name: "Released Name" },
      navigation: [],
    });
    expect(merged.profile.name).toBe("Released Name");
    expect(merged.navigation).toEqual([]);
    expect(merged.experiences).toBe(staticContent.experiences);
    expect(merged.copy).toBe(staticContent.copy);
  });

  it("merges seo per page so pages missing from an older release keep their entry", () => {
    const home = staticContent.seo["/"];
    const merged = withRelease(staticContent, {
      seo: { "/": { ...home, title: "Released title" } },
    });
    expect(merged.seo["/"].title).toBe("Released title");
    expect(merged.seo["/accessibility"]).toBe(
      staticContent.seo["/accessibility"],
    );
    expect(Object.keys(merged.seo)).toEqual(
      expect.arrayContaining(Object.keys(staticContent.seo)),
    );
  });
});

describe("staticContent", () => {
  it("is the bundled content when no release.json is present", () => {
    expect(staticContent.profile.name).toBe("Sravana S Parimi");
    expect(staticContent.experiences.length).toBeGreaterThan(0);
  });
});
