import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, within } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { ThemeProvider } from "@/theme/ThemeContext";
import ErrorPage from "../ErrorPage";

const renderWithProviders = (component: React.ReactElement) => {
  return render(
    <BrowserRouter>
      <ThemeProvider>{component}</ThemeProvider>
    </BrowserRouter>,
  );
};

describe("ErrorPage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should render error message", () => {
    renderWithProviders(<ErrorPage message="Access Denied" code="403" />);
    expect(screen.getByText("Access Denied")).toBeInTheDocument();
  });

  it("should render countdown timer starting at 10", () => {
    renderWithProviders(
      <ErrorPage message="Access Denied" code="403" autoRedirect={true} />,
    );
    expect(screen.getByTestId("countdown-number")).toBeInTheDocument();
    expect(screen.getByTestId("countdown-number")).toHaveTextContent("10");
  });

  it("should decrement countdown every second", () => {
    renderWithProviders(
      <ErrorPage message="Access Denied" code="403" autoRedirect={true} />,
    );
    expect(screen.getByTestId("countdown-number")).toHaveTextContent("10");
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("countdown-number")).toHaveTextContent("9");
  });

  it("should render Go Home button", () => {
    renderWithProviders(<ErrorPage message="Access Denied" code="403" />);
    expect(screen.getByText("Go Home")).toBeInTheDocument();
  });

  it("should display error code", () => {
    renderWithProviders(<ErrorPage message="Not Found" code="404" />);
    expect(screen.getByText(/404/)).toBeInTheDocument();
  });

  it("shows a human 404 with links to Home, Work and Contact", () => {
    renderWithProviders(<ErrorPage message="Page not found" code="404" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "That page isn't here." }),
    ).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Where to go next" });
    const hrefs = within(nav)
      .getAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")]);
    expect(hrefs).toEqual([
      ["Home", "/"],
      ["Work", "/work/"],
      ["Contact", "/contact/"],
    ]);
  });

  it("keeps the Go Home button for non-404 errors", () => {
    renderWithProviders(<ErrorPage message="Nope" code="403" />);
    expect(
      screen.queryByRole("navigation", { name: "Where to go next" }),
    ).not.toBeInTheDocument();
  });

  it("should show SVG error icon", () => {
    const { container } = renderWithProviders(
      <ErrorPage message="Error" code="500" />,
    );
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
  });
});
