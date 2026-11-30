import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildEvents,
  initTelemetry,
  rateVital,
  resetTelemetryForTests,
  scrubUrls,
  telemetryAllowed,
} from "../telemetry";

type Entry = Record<string, unknown>;
class FakeObserver {
  static all: FakeObserver[] = [];
  type = "";
  constructor(readonly cb: (list: { getEntries: () => Entry[] }) => void) {
    FakeObserver.all.push(this);
  }
  observe(opts: { type: string }) {
    this.type = opts.type;
  }
  disconnect() {}
  emit(entries: Entry[]) {
    this.cb({ getEntries: () => entries });
  }
  static of(type: string) {
    return FakeObserver.all.find((o) => o.type === type)!;
  }
}

function setHidden() {
  Object.defineProperty(document, "visibilityState", {
    value: "hidden",
    configurable: true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("rateVital", () => {
  it("uses the spec thresholds", () => {
    expect(rateVital("LCP", 2500)).toBe("good");
    expect(rateVital("LCP", 2501)).toBe("needs-improvement");
    expect(rateVital("LCP", 4001)).toBe("poor");
    expect(rateVital("INP", 200)).toBe("good");
    expect(rateVital("INP", 501)).toBe("poor");
    expect(rateVital("CLS", 0.1)).toBe("good");
    expect(rateVital("CLS", 0.25)).toBe("needs-improvement");
    expect(rateVital("CLS", 0.26)).toBe("poor");
    expect(rateVital("FCP", 1800)).toBe("good");
    expect(rateVital("FCP", 3001)).toBe("poor");
    expect(rateVital("TTFB", 800)).toBe("good");
    expect(rateVital("TTFB", 1801)).toBe("poor");
  });
});

describe("telemetryAllowed", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("is off unless the env flag is exactly true", () => {
    expect(telemetryAllowed()).toBe(false);
    vi.stubEnv("VITE_TELEMETRY_ENABLED", "1");
    expect(telemetryAllowed()).toBe(false);
    vi.stubEnv("VITE_TELEMETRY_ENABLED", "true");
    expect(telemetryAllowed()).toBe(true);
  });
  it("respects Global Privacy Control and Do Not Track", () => {
    vi.stubEnv("VITE_TELEMETRY_ENABLED", "true");
    vi.stubGlobal("navigator", { globalPrivacyControl: true });
    expect(telemetryAllowed()).toBe(false);
    vi.stubGlobal("navigator", { doNotTrack: "1" });
    expect(telemetryAllowed()).toBe(false);
    vi.stubGlobal("navigator", { doNotTrack: "0" });
    expect(telemetryAllowed()).toBe(true);
  });
});

describe("scrubUrls", () => {
  it("drops query strings and fragments from URLs in free text", () => {
    expect(
      scrubUrls(
        "Failed https://x.auth0.com/authorize?code=abc&state=1 at https://a.b/c.js#L2 (https://a.b/d?t=9)",
      ),
    ).toBe(
      "Failed https://x.auth0.com/authorize at https://a.b/c.js (https://a.b/d)",
    );
  });
});

describe("buildEvents", () => {
  it("normalises error fields and caps lengths", () => {
    const [e] = buildEvents(
      [],
      [
        {
          message: "m".repeat(500),
          source: "https://x.test/assets/a.js?v=1#h",
          line: 3,
          col: 4,
          stack: "s".repeat(5000),
          path: "/about/",
        },
      ],
    );
    expect(e).toMatchObject({
      kind: "error",
      line: 3,
      col: 4,
      path: "/about/",
      source: "/assets/a.js",
    });
    expect((e as { message: string }).message).toHaveLength(300);
    expect((e as { stack: string }).stack).toHaveLength(2000);
  });
  it("never exceeds 20 events", () => {
    const vitals = Array.from({ length: 30 }, () => ({
      name: "LCP" as const,
      value: 1,
      path: "/",
    }));
    expect(buildEvents(vitals, [])).toHaveLength(20);
  });
});

describe("initTelemetry", () => {
  let beacon: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    resetTelemetryForTests();
    FakeObserver.all = [];
    vi.stubGlobal("PerformanceObserver", FakeObserver);
    vi.stubEnv("VITE_TELEMETRY_ENABLED", "true");
    vi.stubEnv("VITE_BUILD_ID", "abc1234");
    beacon = vi.fn(() => true);
    Object.defineProperty(navigator, "sendBeacon", {
      value: beacon,
      configurable: true,
    });
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  async function sent() {
    const blob = beacon.mock.calls[0][1] as Blob;
    return { blob, body: JSON.parse(await blob.text()) };
  }

  it("does nothing when disabled", () => {
    vi.stubEnv("VITE_TELEMETRY_ENABLED", "false");
    initTelemetry();
    expect(FakeObserver.all).toHaveLength(0);
    setHidden();
    expect(beacon).not.toHaveBeenCalled();
  });

  it("sends one beacon with release, device and vitals on hidden", async () => {
    initTelemetry();
    FakeObserver.of("paint").emit([
      { name: "first-contentful-paint", startTime: 900 },
    ]);
    FakeObserver.of("largest-contentful-paint").emit([
      { startTime: 1000 },
      { startTime: 3000 },
    ]);
    FakeObserver.of("layout-shift").emit([
      { value: 0.05, startTime: 100, hadRecentInput: false },
      { value: 0.9, startTime: 150, hadRecentInput: true },
      { value: 0.1, startTime: 200, hadRecentInput: false },
    ]);
    FakeObserver.of("event").emit([
      { duration: 64, interactionId: 1 },
      { duration: 612, interactionId: 2 },
    ]);
    setHidden();
    setHidden();
    expect(beacon).toHaveBeenCalledTimes(1);
    const { blob, body } = await sent();
    expect(blob.type).toBe("application/json");
    expect(beacon.mock.calls[0][0]).toBe("/api/public/telemetry");
    expect(body.release).toBe("abc1234");
    expect(["mobile", "desktop"]).toContain(body.device);
    const by = Object.fromEntries(
      body.events.map((e: { name: string }) => [e.name, e]),
    );
    expect(by.LCP).toMatchObject({
      kind: "vital",
      value: 3000,
      rating: "needs-improvement",
    });
    expect(by.CLS.value).toBeCloseTo(0.15);
    expect(by.INP).toMatchObject({ value: 612, rating: "poor" });
    expect(by.FCP).toMatchObject({ value: 900, rating: "good" });
    expect(by.LCP.path).toBe("/");
  });

  it("caps errors at 5 per page view and dedupes messages", async () => {
    initTelemetry();
    window.dispatchEvent(new ErrorEvent("error", { message: "same" }));
    window.dispatchEvent(new ErrorEvent("error", { message: "same" }));
    for (let i = 0; i < 9; i++)
      window.dispatchEvent(new ErrorEvent("error", { message: `boom ${i}` }));
    const rejection = new Event("unhandledrejection") as Event & {
      reason?: unknown;
    };
    rejection.reason = new Error("late");
    window.dispatchEvent(rejection);
    setHidden();
    const { body } = await sent();
    const errors = body.events.filter(
      (e: { kind: string }) => e.kind === "error",
    );
    expect(errors).toHaveLength(5);
    expect(errors.map((e: { message: string }) => e.message)).toEqual([
      "same",
      "boom 0",
      "boom 1",
      "boom 2",
      "boom 3",
    ]);
  });

  it("sends at most one beacon per page view, even for late errors", () => {
    initTelemetry();
    window.dispatchEvent(new ErrorEvent("error", { message: "first" }));
    setHidden();
    window.dispatchEvent(new ErrorEvent("error", { message: "later" }));
    setHidden();
    window.dispatchEvent(new Event("pagehide"));
    expect(beacon).toHaveBeenCalledTimes(1);
  });

  it("falls back to keepalive fetch when sendBeacon declines", () => {
    beacon.mockReturnValue(false);
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null)));
    vi.stubGlobal("fetch", fetchMock);
    initTelemetry();
    window.dispatchEvent(new ErrorEvent("error", { message: "x" }));
    setHidden();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/public/telemetry",
      expect.objectContaining({ method: "POST", keepalive: true }),
    );
  });

  it("never throws or logs when everything fails", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "PerformanceObserver",
      class {
        constructor() {
          throw new Error("nope");
        }
      },
    );
    beacon.mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.stubGlobal("fetch", () => {
      throw new Error("blocked");
    });
    expect(() => initTelemetry()).not.toThrow();
    window.dispatchEvent(new ErrorEvent("error", { message: "x" }));
    expect(() => setHidden()).not.toThrow();
    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});
