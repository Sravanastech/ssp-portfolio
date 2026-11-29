import { describe, expect, it } from "vitest";
import { pagePath } from "@/lib/pagePath";

describe("pagePath", () => {
  it("uses the served trailing-slash form for public pages", () => {
    expect(pagePath("/accessibility")).toBe("/accessibility/");
    expect(pagePath("/work")).toBe("/work/");
    expect(pagePath("/work/")).toBe("/work/");
    expect(pagePath("/work/some-study")).toBe("/work/some-study/");
    expect(pagePath("/about#experience")).toBe("/about/#experience");
    expect(pagePath("/contact?x=1")).toBe("/contact/?x=1");
  });
  it("leaves home, app routes and external URLs alone", () => {
    for (const to of ["/", "/resume", "/admin/inbox", "https://x.com/work"])
      expect(pagePath(to)).toBe(to);
  });
});
