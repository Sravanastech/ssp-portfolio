import { describe, expect, it } from "vitest";
import {
  entryMatches,
  newYorkDay,
  resolveAppearance,
  type AppearanceInput,
  type Schedule,
  type ScheduleEntry,
} from "../resolve";
import { isLookId } from "../registry";
import bundled from "../schedule.json";
import seasons from "../seasons.json";

// Typed here because a deploy may bake in settings with no entries.
const schedule: Schedule = bundled;

const entry = (over: Partial<ScheduleEntry> = {}): ScheduleEntry => ({
  id: "test",
  from: "2027-03-01",
  to: "2027-03-03",
  ...over,
});
const resolve = (over: Partial<AppearanceInput> = {}, entries = [entry()]) =>
  resolveAppearance({
    now: new Date("2027-03-02T17:00:00Z"),
    schedule: { version: 1, enabled: true, defaultLook: "studio", entries },
    seasonIds: ["snow", "evergreen"],
    storedLook: null,
    seasonsOff: false,
    search: "",
    ...over,
  });

describe("newYorkDay", () => {
  it.each([
    ["2027-01-01T04:59:59Z", "2026-12-31"],
    ["2027-01-01T05:00:00Z", "2027-01-01"],
    // Daylight saving: New York is UTC-4 in summer.
    ["2027-07-04T03:59:59Z", "2027-07-03"],
    ["2027-07-04T04:00:00Z", "2027-07-04"],
  ])("%s is %s", (utc, day) => {
    expect(newYorkDay(new Date(utc))).toBe(day);
  });
});

describe("entryMatches", () => {
  it.each([
    ["2027-02-28", false],
    ["2027-03-01", true],
    ["2027-03-03", true],
    ["2027-03-04", false],
    ["2028-03-02", false],
  ])("one-off range on %s: %s", (day, expected) => {
    expect(entryMatches(entry(), day)).toBe(expected);
  });

  it.each([
    ["2026-11-30", false],
    ["2026-12-01", true],
    ["2031-01-15", true],
    ["2027-02-28", true],
    ["2028-02-29", true],
    ["2027-03-01", false],
  ])("yearly range across New Year on %s: %s", (day, expected) => {
    const winter = entry({
      from: "2026-12-01",
      to: "2027-02-28",
      repeat: "yearly",
    });
    expect(entryMatches(winter, day)).toBe(expected);
  });

  it("ignores disabled and malformed entries", () => {
    expect(entryMatches(entry({ enabled: false }), "2027-03-02")).toBe(false);
    expect(entryMatches(entry({ from: "March 1" }), "2027-03-02")).toBe(false);
  });
});

describe("resolveAppearance", () => {
  it("uses the default when nothing is scheduled", () => {
    expect(resolve({}, [])).toEqual({ look: "studio", season: null });
  });

  it("lets a schedule switch the look, the season, or both", () => {
    expect(resolve({}, [entry({ season: "snow" })]).season).toBe("snow");
    expect(resolve({}, [entry({ look: "aether" })]).look).toBe("aether");
    expect(
      resolve({}, [entry({ season: "snow" }), entry({ look: "studio" })]),
    ).toEqual({ look: "studio", season: "snow" });
  });

  it("gives overlapping entries priority by list order", () => {
    expect(
      resolve({}, [entry({ season: "evergreen" }), entry({ season: "snow" })])
        .season,
    ).toBe("evergreen");
  });

  it("puts the visitor's own look above the schedule and keeps the season", () => {
    expect(
      resolve({ storedLook: "studio" }, [
        entry({ look: "aether", season: "snow" }),
      ]),
    ).toEqual({ look: "studio", season: "snow" });
  });

  it("respects a visitor who turned seasons off", () => {
    expect(
      resolve({ seasonsOff: true }, [entry({ season: "snow" })]).season,
    ).toBeNull();
  });

  it("stops everything with the master switch", () => {
    expect(
      resolve({
        schedule: {
          version: 1,
          enabled: false,
          defaultLook: "studio",
          entries: [entry({ look: "aether", season: "snow" })],
        },
      }),
    ).toEqual({ look: "studio", season: null });
  });

  it("previews a look, a season and a date above everything else", () => {
    expect(
      resolve(
        { search: "?look=pattern&season=snow", storedLook: "aether" },
        [],
      ),
    ).toEqual({ look: "pattern", season: "snow" });
    expect(
      resolve({ search: "?date=2027-03-04" }, [entry({ season: "snow" })])
        .season,
    ).toBeNull();
    expect(
      resolve({ search: "?season=none" }, [entry({ season: "snow" })]).season,
    ).toBeNull();
  });

  it("ignores unknown ids", () => {
    expect(
      resolve({ search: "?look=x&season=y", storedLook: "kinetic" }, [
        entry({ look: "nope", season: "nope" }),
      ]),
    ).toEqual({ look: "studio", season: null });
  });

  it("never applies a season to a look that opts out", () => {
    expect(
      resolve({ storedLook: "aether" }, [entry({ season: "snow" })]).season,
    ).toBeNull();
  });
});

describe("shipped data", () => {
  it("has a valid schedule", () => {
    expect(isLookId(schedule.defaultLook)).toBe(true);
    const ids = schedule.entries.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of schedule.entries) {
      // A real calendar date survives a round trip; 2027-02-30 does not.
      for (const day of [item.from, item.to])
        expect(new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10)).toBe(
          day,
        );
      expect(item.from <= item.to, `${item.id} ends before it starts`).toBe(
        true,
      );
      expect(
        item.look || item.season,
        `${item.id} changes nothing`,
      ).toBeTruthy();
      if (item.look) expect(isLookId(item.look)).toBe(true);
      if (item.season) expect(Object.keys(seasons)).toContain(item.season);
    }
  });

  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const value = parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it.each(Object.entries(seasons))("%s stays readable", (_id, season) => {
    for (const [mode, ink] of [
      ["light", "#111111"],
      ["dark", "#f4f4ef"],
    ] as const) {
      const palette = season[mode];
      expect(contrast(palette.ground, ink)).toBeGreaterThanOrEqual(7);
      expect(contrast(palette.accent, palette.onAccent)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(contrast(palette.accent, palette.ground)).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });
});
