import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import AccessibilityPage from "../AccessibilityPage";

const renderPage = () =>
  render(
    <BrowserRouter>
      <AccessibilityPage />
    </BrowserRouter>,
  );

describe("AccessibilityPage", () => {
  it("has one h1 and states the WCAG 2.2 AA target", () => {
    renderPage();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText(/WCAG 2\.2 level AA/)).toBeInTheDocument();
  });

  it("covers testing, known limits and how to report a barrier", () => {
    renderPage();
    for (const name of [
      "What I build in",
      "How it is tested",
      "Known limits",
      "Tell me about a barrier",
    ])
      expect(
        screen.getByRole("heading", { level: 2, name }),
      ).toBeInTheDocument();
  });

  it("links to the contact page and publishes no email, phone or location", () => {
    const { container } = renderPage();
    const link = screen.getByRole("link", { name: "send me a message" });
    expect(link).toHaveAttribute("href", "/contact/");
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/@[a-z0-9-]+\.[a-z]/i);
    expect(text).not.toMatch(/\d{3}[-. ]\d{3}[-. ]\d{4}/);
    expect(
      within(container).queryByText(/Cincinnati/i),
    ).not.toBeInTheDocument();
  });
});
