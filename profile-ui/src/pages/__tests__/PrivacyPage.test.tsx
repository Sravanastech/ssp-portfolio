import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import PrivacyPage from "../PrivacyPage";

const renderPage = () =>
  render(
    <BrowserRouter>
      <PrivacyPage />
    </BrowserRouter>,
  );

describe("PrivacyPage", () => {
  it("describes performance and error reports truthfully", () => {
    const { container } = renderPage();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "5. Performance and error reports",
      }),
    ).toBeInTheDocument();
    const text = container.textContent ?? "";
    expect(text).toMatch(/Retention: reports are deleted after 30 days/);
    expect(text).toMatch(/Global Privacy Control or Do Not Track/);
    expect(text).toMatch(/cookies, identifiers of any kind, your IP address/);
    expect(text).toMatch(/hash is never saved/);
  });

  it("no longer claims the site sends no monitoring events", () => {
    const { container } = renderPage();
    expect(container.textContent).not.toMatch(/does not send monitoring/);
  });

  it("keeps section numbers in order", () => {
    renderPage();
    const numbers = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => Number.parseInt(h.textContent ?? "", 10));
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
