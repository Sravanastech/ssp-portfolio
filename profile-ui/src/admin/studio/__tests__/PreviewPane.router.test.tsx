import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PreviewPane from "../PreviewPane";
import seed from "@content-schema/../seed/portfolio.json";

describe("PreviewPane", () => {
  it("renders the real page inside the admin's own router without crashing", async () => {
    render(
      <MemoryRouter initialEntries={["/admin/content/about/profile"]}>
        <PreviewPane
          page="About"
          content={seed as Record<string, unknown>}
          error={false}
        />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("complementary", {
        name: "Preview of the About page",
      }),
    ).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.queryByText(/Something went wrong/i)).toBeNull();
  });
});
