import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import BoxArt from "../BoxArt";
import BoxWall from "../BoxWall";

const content = vi.hoisted(() => ({ caseStudies: [] as unknown[] }));
vi.mock("@/content/siteContentContext", () => ({
  useSiteContent: () => content,
}));

/** The CMS can publish any number of projects, with ids the look has never seen. */
const projects = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `new-${index}`,
    slug: `new-${index}`,
    name: `Project ${index}: subtitle`,
    organization: `Employer ${index}`,
    summary: `Summary ${index}`,
  }));

describe("BoxWall", () => {
  it.each([0, 1, 6, 9, 20])("gives each of %i projects one box", (count) => {
    content.caseStudies = projects(count);
    const { container } = render(
      <MemoryRouter>
        <BoxWall />
      </MemoryRouter>,
    );
    expect(screen.queryAllByRole("link")).toHaveLength(count);
    expect(screen.queryAllByRole("button")).toHaveLength(count);
    expect(container.querySelectorAll(".bw-course").length).toBeGreaterThan(5);
  });

  it("names a box by employer and short name, and describes it", () => {
    content.caseStudies = projects(1);
    render(
      <MemoryRouter>
        <BoxWall />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: /Employer 0.*Project 0/ });
    expect(link).not.toHaveTextContent("subtitle");
    expect(link).toHaveAccessibleDescription("Summary 0");
  });
});

describe("the summary button", () => {
  it("opens its own summary, and Escape closes it", () => {
    content.caseStudies = projects(2);
    render(
      <MemoryRouter>
        <BoxWall />
      </MemoryRouter>,
    );
    const [first, second] = screen.getAllByRole("button");
    expect(first).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(first);
    expect(first).toHaveAttribute("aria-expanded", "true");
    expect(second).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById("bw-card-new-0")).toHaveTextContent(
      "Summary 0",
    );
    fireEvent.keyDown(first, { key: "Escape" });
    expect(first).toHaveAttribute("aria-expanded", "false");
  });
});

describe("BoxArt", () => {
  it("draws a labelled box for an unknown project", () => {
    content.caseStudies = projects(1);
    render(<BoxArt id="new-0" />);
    expect(
      screen.getByRole("img", { name: /closed box for Project 0\./ }),
    ).toBeInTheDocument();
  });
});
