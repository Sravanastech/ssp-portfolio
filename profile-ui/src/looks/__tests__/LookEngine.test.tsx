import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppearanceControls from "@/components/appearance/AppearanceControls";
import { ParadigmProvider, useParadigm } from "@/theme/ParadigmContext";
import { ThemeProvider } from "@/theme/ThemeContext";
import LookSignature from "../LookSignature";
import { loadLook } from "../lookModules";

const root = document.documentElement;

function State() {
  const { paradigm, season } = useParadigm();
  return <output>{`${paradigm}/${season ?? "none"}`}</output>;
}
const open = (search: string) => {
  window.history.replaceState(null, "", `/${search}`);
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <ParadigmProvider>
          <State />
          <AppearanceControls />
        </ParadigmProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  window.history.replaceState(null, "", "/");
  delete root.dataset.season;
  delete root.dataset.motion;
});

describe("previews", () => {
  it("opens a look and a season from the link without saving them", () => {
    open("?look=pattern&season=snow");
    expect(screen.getByText("pattern/snow")).toBeInTheDocument();
    expect(root.dataset.paradigm).toBe("pattern");
    expect(root.dataset.season).toBe("snow");
    expect(root.style.getPropertyValue("--season-light-ground")).toMatch(/^#/);
    expect(localStorage.getItem("portfolio-paradigm")).toBeNull();
  });

  it("ignores the owner's live settings while previewing", async () => {
    const live = vi.spyOn(globalThis, "fetch");
    open("?look=pattern");
    await act(async () => {});
    expect(live).not.toHaveBeenCalled();
  });
});

describe("seasonal switch", () => {
  it("is hidden while no season is running", () => {
    open("");
    expect(
      screen.queryByRole("switch", { name: "Seasonal touches" }),
    ).toBeNull();
  });

  it("saves the visitor's opt-out, and reset forgets it", () => {
    open("?season=snow");
    fireEvent.click(screen.getByRole("switch", { name: "Seasonal touches" }));
    expect(localStorage.getItem("portfolio-seasons")).toBe("off");
    fireEvent.click(screen.getByRole("button", { name: "Reset to defaults" }));
    expect(localStorage.getItem("portfolio-seasons")).toBeNull();
  });
});

describe("LookSignature", () => {
  const page = () => (
    <MemoryRouter>
      <ParadigmProvider>
        <LookSignature />
        <main id="main-content">
          <h1>Real heading</h1>
        </main>
      </ParadigmProvider>
    </MemoryRouter>
  );

  it("never touches the heading when motion is reduced", async () => {
    window.history.replaceState(null, "", "/?look=pattern");
    root.dataset.motion = "reduced";
    await loadLook("pattern");
    const frame = vi.spyOn(window, "requestAnimationFrame");
    render(page());
    await act(async () => {});
    expect(screen.getByRole("heading")).toHaveTextContent("Real heading");
    expect(document.querySelector(".ps-trace")).toBeNull();
    expect(frame).not.toHaveBeenCalled();
  });
});
