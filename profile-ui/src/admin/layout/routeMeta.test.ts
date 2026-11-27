import { describe, expect, it } from "vitest";
import { routeMeta } from "./routeMeta";

describe("routeMeta", () => {
  it.each([
    ["/admin", "Home"],
    ["/admin/", "Home"],
    ["/admin/content", "Studio"],
    ["/admin/content/about/experience", "Studio"],
    ["/admin/content/raw", "Raw content"],
    ["/admin/inbox", "Inbox"],
    ["/admin/people", "People"],
    ["/admin/settings/team", "Team"],
    ["/admin/settings/audit", "Audit log"],
  ])("%s -> %s", (path, title) => {
    const m = routeMeta(path);
    expect(m.title).toBe(title);
    expect(m.breadcrumb[0]).toBe("Admin");
  });
  it("falls back for unknown paths", () => {
    expect(routeMeta("/admin/nope").title).toBe("Admin");
  });
});
