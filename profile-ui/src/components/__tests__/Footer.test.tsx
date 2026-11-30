import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import Footer from "../Footer";

describe("Footer", () => {
  it("does not render the appearance settings disclosure or theme controls", () => {
    const { container } = render(
      <BrowserRouter>
        <Footer />
      </BrowserRouter>,
    );

    expect(container.querySelector("details.appearance-settings")).toBeNull();
    expect(container.querySelector(".theme-switcher")).toBeNull();
    expect(container.querySelector(".composition-switcher")).toBeNull();
  });

  it("links the legal pages, including the accessibility statement", () => {
    render(
      <BrowserRouter>
        <Footer />
      </BrowserRouter>,
    );
    const legal = screen.getByRole("navigation", { name: "Legal" });
    expect(
      within(legal).getByRole("link", { name: "Accessibility" }),
    ).toHaveAttribute("href", "/accessibility/");
  });
});
