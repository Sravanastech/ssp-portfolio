import { beforeEach, afterEach, describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@/theme/ThemeContext";
import HomePage from "../HomePage";
import Layout from "@/layouts/Layout";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

const renderWithProviders = (component: React.ReactElement) => {
  return render(
    <BrowserRouter>
      <HelmetProvider>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <Layout>{component}</Layout>
          </QueryClientProvider>
        </ThemeProvider>
      </HelmetProvider>
    </BrowserRouter>,
  );
};

// Studio markup under test: Aether is the default design, so pin the stored choice.
const pinStudio = () => {
  beforeEach(() => localStorage.setItem("portfolio-paradigm", "studio"));
  afterEach(() => localStorage.clear());
};

describe("HomePage Integration Tests", () => {
  pinStudio();
  it("should render the hero section with headline", () => {
    renderWithProviders(<HomePage />);

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings.length).toBeGreaterThan(0);
    expect(headings[0]).toHaveTextContent(
      "Full stack engineer. Technical lead.",
    );
  });

  it("should render approach section", () => {
    renderWithProviders(<HomePage />);

    expect(
      screen.getByText("From full stack to team delivery."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Interfaces for complex work/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Services that support the experience/i),
    ).toBeInTheDocument();
  });

  it("should render call to action section", () => {
    renderWithProviders(<HomePage />);

    expect(
      screen.getByText("Hiring for a senior engineering role?"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Tell me about the role/i)).toBeInTheDocument();
  });

  it("should have link to contact page", () => {
    renderWithProviders(<HomePage />);

    const contactLinks = screen.getAllByRole("link", {
      name: /send message|get in touch/i,
    });
    expect(contactLinks.length).toBeGreaterThan(0);
  });

  it("should have link to about page", () => {
    renderWithProviders(<HomePage />);

    const aboutLink = screen.getByRole("link", {
      name: /more about my approach/i,
    });
    expect(aboutLink).toHaveAttribute("href", "/about/");
  });
});

describe("HomePage paradigm toggle", () => {
  it("switches to kinetic, mounts ticker, returns to studio, keeps focus", async () => {
    localStorage.clear();
    renderWithProviders(<HomePage />);
    fireEvent.click(screen.getAllByRole("button", { name: "Appearance" })[0]);
    const toggle = screen.getByRole("radio", { name: "Kinetic" });
    toggle.focus();
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.paradigm).toBe("kinetic");
    expect(
      await screen.findByRole("region", { name: /kinetic telemetry ticker/i }),
    ).toBeInTheDocument();
    expect(toggle).toHaveFocus();
    const back = screen.getByRole("radio", { name: "Studio" });
    back.focus();
    fireEvent.click(back);
    expect(document.documentElement.dataset.paradigm).toBe("studio");
    expect(
      screen.queryByRole("region", { name: /kinetic telemetry ticker/i }),
    ).not.toBeInTheDocument();
    expect(back).toHaveFocus();
    localStorage.clear();
  });
});

describe("HomePage section headings", () => {
  pinStudio();
  it("mirrors each heading text in data-ghost", () => {
    const { container } = renderWithProviders(<HomePage />);
    const wrappers = container.querySelectorAll(".studio-section-heading");
    expect(wrappers.length).toBeGreaterThan(0);
    wrappers.forEach((el) => {
      const heading = el.querySelector("h1, h2, h3")!;
      const text = Array.from(heading.childNodes)
        .map((n) => (n.nodeType === 3 ? n.textContent : " "))
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      expect(el.getAttribute("data-ghost")).toBe(text);
    });
  });
});
