import { describe, expect, it } from "vitest";
import {
  actionWords,
  barHeights,
  computeDelta,
  deltaText,
  deltaTone,
  formatHours,
  niceMax,
  sparkPoints,
  yTicks,
} from "../metrics";

describe("computeDelta", () => {
  it("reports up with a rounded percent", () => {
    const d = computeDelta(12, 8);
    expect(d).toMatchObject({ dir: "up", pct: 50, abs: 4, isNew: false });
    expect(deltaText(d)).toBe("Up 50%");
  });
  it("reports down", () => {
    const d = computeDelta(1, 4);
    expect(d).toMatchObject({ dir: "down", pct: 75 });
    expect(deltaText(d)).toBe("Down 75%");
  });
  it("handles a zero previous period without dividing by zero", () => {
    const d = computeDelta(3, 0);
    expect(d).toMatchObject({ dir: "up", pct: null, isNew: true });
    expect(deltaText(d)).toBe("Up 3 (new)");
  });
  it("is flat when both are zero or equal", () => {
    expect(computeDelta(0, 0).dir).toBe("flat");
    expect(deltaText(computeDelta(5, 5))).toBe("No change");
  });
  it("tones depend on whether up or down is good", () => {
    expect(deltaTone(computeDelta(2, 1), "up")).toBe("good");
    expect(deltaTone(computeDelta(2, 1), "down")).toBe("bad");
    expect(deltaTone(computeDelta(2, 1), "neutral")).toBe("neutral");
    expect(deltaTone(computeDelta(1, 1), "down")).toBe("neutral");
  });
});

describe("scaling with zero data", () => {
  it("niceMax never drops below 1", () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(NaN)).toBe(1);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(130)).toBe(200);
  });
  it("bars are zero height, never NaN", () => {
    expect(barHeights([0, 0, 0], 100)).toEqual([0, 0, 0]);
    expect(barHeights([], 100)).toEqual([]);
  });
  it("bars scale to the shared top and keep a visible minimum", () => {
    expect(barHeights([5, 10], 100, 10)).toEqual([50, 100]);
    expect(barHeights([1], 100, 1000)).toEqual([2]);
  });
  it("sparkline is a flat baseline for all zeros and finite for one point", () => {
    expect(sparkPoints([0, 0, 0], 80, 24)).toBe("0.0,24.0 40.0,24.0 80.0,24.0");
    expect(sparkPoints([], 80, 24)).toBe("");
    expect(sparkPoints([4], 80, 24)).not.toContain("NaN");
  });
  it("ticks include 0 and the nice max", () => {
    expect(yTicks(0)).toEqual([0, 1]);
    expect(yTicks(40)).toEqual([0, 10, 20, 30, 40, 50]);
  });
});

describe("formatting", () => {
  it("formats reply hours", () => {
    expect(formatHours(0.25)).toBe("15 min");
    expect(formatHours(6.5)).toBe("6.5 h");
    expect(formatHours(72)).toBe("3.0 days");
  });
  it("turns action codes into words", () => {
    expect(actionWords("studio.save")).toBe("saved a draft");
    expect(actionWords("some.new_thing")).toBe("some new thing");
  });
});
