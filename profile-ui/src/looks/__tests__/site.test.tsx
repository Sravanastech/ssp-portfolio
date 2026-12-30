import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ParadigmProvider, useParadigm } from "@/theme/ParadigmContext";
import type { Schedule } from "../resolve";
import { currentSite, parseSite, SITE_STORAGE_KEY } from "../site";

const site = (over: Partial<Schedule> = {}): Schedule => ({
  version: 100,
  enabled: true,
  defaultLook: "transit",
  entries: [],
  ...over,
});
const serve = (body: unknown, status = 200) =>
  vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      status === 204 ? new Response(null, { status }) : Response.json(body),
    );
const cached = () => localStorage.getItem(SITE_STORAGE_KEY);

function Probe() {
  const { paradigm, adoptSite, toggleParadigm } = useParadigm();
  return (
    <>
      <output>{paradigm}</output>
      <button onClick={() => adoptSite(site({ version: 200 }))}>adopt</button>
      <button onClick={() => toggleParadigm()}>toggle</button>
    </>
  );
}
const open = () =>
  render(
    <ParadigmProvider>
      <Probe />
    </ParadigmProvider>,
  );
const shows = (look: string) =>
  waitFor(() => expect(screen.getByText(look)).toBeInTheDocument());

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
});

describe("parseSite", () => {
  it("accepts server documents, including null optional fields", () => {
    const entry = { id: "a", enabled: true, from: "x", to: "y", look: null };
    expect(parseSite(site({ entries: [entry] }))).not.toBeNull();
  });
  it.each([
    [null],
    ["text"],
    [{}],
    [site({ version: "1" as never })],
    [site({ entries: {} as never })],
    [site({ entries: [null as never] })],
    [site({ entries: [{ id: "a" } as never] })],
  ])("rejects %j", (value) => expect(parseSite(value)).toBeNull());
});

describe("currentSite", () => {
  it("falls back to the bundled settings when the cache is missing, broken or older", () => {
    for (const value of [null, "{", JSON.stringify(site({ version: -1 }))]) {
      if (value !== null) localStorage.setItem(SITE_STORAGE_KEY, value);
      expect(currentSite().defaultLook).toBe("studio");
    }
    localStorage.setItem(SITE_STORAGE_KEY, JSON.stringify(site()));
    expect(currentSite().defaultLook).toBe("transit");
  });
});

describe("the owner's live settings", () => {
  it("reach an open page and are cached for the next first paint", async () => {
    serve(site());
    open();
    await shows("transit");
    expect(document.documentElement.dataset.paradigm).toBe("transit");
    expect(JSON.parse(cached()!).version).toBe(100);
  });

  it("never override the visitor's own choice", async () => {
    localStorage.setItem("portfolio-paradigm", "boxes");
    serve(site());
    open();
    await waitFor(() => expect(cached()).not.toBeNull());
    expect(screen.getByText("boxes")).toBeInTheDocument();
  });

  it("wait for the next visit when the visitor is already reading", async () => {
    Object.defineProperty(window, "scrollY", { value: 5000 });
    serve(site());
    open();
    await waitFor(() => expect(cached()).not.toBeNull());
    expect(screen.getByText("studio")).toBeInTheDocument();
  });

  it("change nothing when none are saved, the API is down or the copy is older", async () => {
    localStorage.setItem(
      SITE_STORAGE_KEY,
      JSON.stringify(site({ version: 300, defaultLook: "boxes" })),
    );
    for (const mock of [
      () => serve(null, 204),
      () => vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("down")),
      () => serve(site()),
    ]) {
      const call = mock();
      const view = open();
      await waitFor(() => expect(call).toHaveBeenCalled());
      await act(async () => {});
      expect(screen.getByText("boxes")).toBeInTheDocument();
      view.unmount();
      vi.restoreAllMocks();
    }
  });

  it("apply at once when saved here, replacing the owner's earlier pick", async () => {
    serve(null, 204);
    localStorage.setItem("portfolio-paradigm", "boxes");
    open();
    act(() => screen.getByText("adopt").click());
    await shows("transit");
    expect(localStorage.getItem("portfolio-paradigm")).toBeNull();
    expect(currentSite().version).toBe(200);
  });

  it("follow a save made in another tab", async () => {
    serve(null, 204);
    open();
    const newValue = JSON.stringify(site());
    localStorage.setItem(SITE_STORAGE_KEY, newValue);
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: SITE_STORAGE_KEY, newValue }),
      );
    });
    await shows("transit");
  });

  it("are what a visitor returns to when leaving Experience mode", async () => {
    serve(null, 204);
    localStorage.setItem(SITE_STORAGE_KEY, JSON.stringify(site()));
    localStorage.setItem("portfolio-paradigm", "aether");
    open();
    act(() => screen.getByText("toggle").click());
    await shows("transit");
  });
});
