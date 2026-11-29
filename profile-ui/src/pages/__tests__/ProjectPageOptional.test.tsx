import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { ThemeProvider } from "@/theme/ThemeContext";
import { ContentContext, staticContent } from "@/content/siteContentContext";
import ProjectPage from "../ProjectPage";

const base = staticContent.caseStudies[0];

const renderStudy = (study: object, slug: string) =>
  render(
    <ContentContext.Provider
      value={{
        ...staticContent,
        caseStudies: [{ ...base, ...study }, ...staticContent.caseStudies],
      }}
    >
      <HelmetProvider>
        <MemoryRouter initialEntries={[`/work/${slug}`]}>
          <ThemeProvider>
            <Routes>
              <Route path="/work/:slug" element={<ProjectPage />} />
            </Routes>
          </ThemeProvider>
        </MemoryRouter>
      </HelmetProvider>
    </ContentContext.Provider>,
  );

describe("ProjectPage optional decision-record fields", () => {
  it("renders metrics, decisions and artifact only when present", () => {
    renderStudy(
      {
        id: "brand-new-study",
        slug: undefined,
        name: "Brand new study",
        metrics: [{ label: "Build time", before: "12 min", after: "4 min" }],
        decisions: [
          {
            context: "Slow builds",
            options: "Cache or split",
            choice: "Split the build",
            tradeoff: "More config",
          },
        ],
        artifact: { title: "Flow diagram", url: "/images/flow.webp" },
      },
      "brand-new-study",
    );
    expect(screen.getByText("12 min → 4 min")).toBeInTheDocument();
    expect(screen.getByText("Split the build")).toBeInTheDocument();
    expect(screen.getByAltText("Flow diagram")).toHaveAttribute(
      "src",
      "/images/flow.webp",
    );
  });

  it("renders the lessons list under its own heading when present", () => {
    renderStudy(
      {
        id: "lessons-study",
        slug: undefined,
        name: "Lessons study",
        lessons: ["Start with blocks.", "Ship one default first."],
      },
      "lessons-study",
    );
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "What I'd do differently",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Start with blocks.")).toBeInTheDocument();
    expect(screen.getByText("Ship one default first.")).toBeInTheDocument();
  });

  it("omits those sections for a bundled study and still resolves a slug-less new study by id", () => {
    renderStudy({ id: "another-study", slug: undefined }, "another-study");
    expect(screen.queryByText("Key decisions")).not.toBeInTheDocument();
    expect(screen.queryByText("Measured results")).not.toBeInTheDocument();
    expect(
      screen.queryByText("What I'd do differently"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Project not found")).not.toBeInTheDocument();
  });
});
