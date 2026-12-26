import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import {
  ContentContext,
  staticContent,
  type SiteContent,
} from "@/content/siteContentContext";
import look from "../look-standard";

const study = (
  id: string,
  organization: string,
  technologies: string[],
): SiteContent["caseStudies"][number] => ({
  ...staticContent.caseStudies[0],
  id,
  slug: id,
  name: `${id} work: a subtitle`,
  organization,
  technologies,
});

// Ids the look has never heard of, in "newest first" order.
const caseStudies = [
  study("alpha", "Zenith", ["React", "TypeScript", "Java"]),
  study("bravo", "Acme", ["Vue 3"]),
  study("charlie", "Midway", ["JSF", "Java"]),
];

const open = () => {
  const HeroStage = look.HeroStage;
  return render(
    <MemoryRouter>
      <ContentContext.Provider value={{ ...staticContent, caseStudies }}>
        <HeroStage />
      </ContentContext.Provider>
    </MemoryRouter>,
  );
};
const organizations = () =>
  within(screen.getByRole("list"))
    .getAllByRole("link")
    .map((link) => link.querySelector(".st-org")!.textContent);
const button = (name: string) => screen.getByRole("button", { name });
const preview = () =>
  document.querySelector(".st-preview [data-art]")?.getAttribute("data-art");

describe("Standard project index", () => {
  it.each([
    ["Organization", ["Acme", "Midway", "Zenith"], "sorted by organization"],
    ["Technology", ["Midway", "Zenith", "Acme"], "sorted by technology"],
  ])(
    "sorts by %s, marks it pressed, keeps focus and announces it",
    (name, expected, said) => {
      open();
      expect(organizations()).toEqual(["Zenith", "Acme", "Midway"]);
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      button(name).focus();
      fireEvent.click(button(name));

      expect(organizations()).toEqual(expected);
      expect(button(name)).toHaveAttribute("aria-pressed", "true");
      expect(button("Newest")).toHaveAttribute("aria-pressed", "false");
      expect(button(name)).toHaveFocus();
      expect(screen.getByRole("status")).toHaveTextContent(said);
      expect(screen.getByRole("status")).toHaveAttribute("role", "status");
    },
  );

  it("returns to the content's order with Newest", () => {
    open();
    fireEvent.click(button("Organization"));
    button("Newest").focus();
    fireEvent.click(button("Newest"));

    expect(organizations()).toEqual(["Zenith", "Acme", "Midway"]);
    expect(button("Newest")).toHaveAttribute("aria-pressed", "true");
    expect(button("Newest")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("newest order");
  });

  it("links every row and lists up to two technologies in data order", () => {
    open();
    const [first, second] = within(screen.getByRole("list")).getAllByRole(
      "link",
    );
    expect(first).toHaveAttribute("href", expect.stringContaining("alpha"));
    expect(first.querySelector(".st-name")).toHaveTextContent(/^alpha work$/);
    expect(first.querySelector(".st-tech")).toHaveTextContent(
      /^React, TypeScript$/,
    );
    expect(second.querySelector(".st-tech")).toHaveTextContent(/^Vue 3$/);
  });

  it("previews the first row, then keeps the last row chosen", () => {
    open();
    expect(preview()).toBe("alpha");
    const link = within(screen.getByRole("list")).getAllByRole("link")[1];
    fireEvent.focus(link);
    expect(preview()).toBe("bravo");
    expect(link).toHaveAttribute("data-on");
    fireEvent.blur(link);
    expect(link).not.toHaveAttribute("data-on");
    expect(preview()).toBe("bravo");
  });

  it("draws the fallback artwork for an unknown project id", () => {
    const Art = look.ProjectArt;
    render(<Art id="not-in-this-look" />);
    expect(
      screen.getByRole("img", {
        name: "Illustration: a half disc against a square.",
      }),
    ).toHaveAttribute("data-art", "not-in-this-look");
  });
});
