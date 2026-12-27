import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SiteText, SnapshotProvider } from "@/content/SiteContent";
import { staticContent } from "@/content/siteContentContext";

const id = "components.HeroSection.text.9";
const show = (copy: Record<string, string>) =>
  render(
    <SnapshotProvider
      content={{ ...staticContent, copy: copy as typeof staticContent.copy }}
    >
      <SiteText id={id} />
    </SnapshotProvider>,
  ).container.textContent;

it("uses the bundled wording when saved content predates a new text", () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(show({})).toBe("View resume");
});

it("keeps saved wording, including text cleared on purpose", () => {
  expect(show({ [id]: "See my resume" })).toBe("See my resume");
  expect(show({ [id]: "" })).toBe("");
});
