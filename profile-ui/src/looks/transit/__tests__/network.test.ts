import { describe, expect, it } from "vitest";
import { caseStudies } from "@/data/caseStudies";
import { experiences } from "@/data/profile";
import { NARROW, WIDE } from "../layouts";
import { linesOf, yearsOf } from "../network";
import { planMap } from "../plan";

const added = (n: number) => ({
  ...caseStudies[0],
  id: `added-${n}`,
  technologies: ["Cobol"],
});

describe.each([
  ["wide", WIDE],
  ["narrow", NARROW],
])("%s transit map", (_, layout) => {
  const lines = linesOf(caseStudies);
  const dated = (study: (typeof caseStudies)[number]) =>
    yearsOf(study, experiences) !== "";
  const { stations, tracks } = planMap(layout, caseStudies, lines, dated);

  it("stops a line only where the project lists that technology", () => {
    expect(stations).toHaveLength(caseStudies.length);
    for (const { study, stops } of stations)
      expect(stops.map((line) => line.tech).sort()).toEqual(
        lines
          .map((line) => line.tech)
          .filter((tech) => study.technologies.includes(tech))
          .sort(),
      );
  });

  it("draws clean track with entrance times inside the run", () => {
    expect(new Set(tracks.map((track) => track.line.tech)).size).toBe(
      lines.length,
    );
    for (const track of tracks) {
      expect(track.path).not.toMatch(/NaN|Infinity/);
      expect(track.from).toBeGreaterThanOrEqual(0);
      expect(track.to).toBeLessThanOrEqual(1);
    }
  });

  it("bends every lane concentrically, never pinching a corner", () => {
    for (const { path, lane } of tracks)
      for (const [, radius] of path.matchAll(/A([\d.]+)/g))
        expect(Math.abs(Number(radius) - layout.radius)).toBeCloseTo(
          Math.abs(lane),
          0,
        );
  });

  it("keeps undated work off the dated route", () => {
    const undated = caseStudies.filter((study) => !dated(study));
    expect(undated.map((study) => study.id)).toEqual(["this-site"]);
    const station = stations.find((item) => item.study.id === "this-site")!;
    expect(station.slot).toBe(layout.apartSlot);
    expect(tracks.filter((track) => track.apart)).toHaveLength(
      station.stops.length,
    );
  });

  it("survives projects the Studio adds, and none at all", () => {
    const more = [...caseStudies, added(1), added(2), added(3)];
    const grown = planMap(layout, more, linesOf(more), dated);
    expect(grown.stations.map((item) => item.study.id)).toContain("added-1");
    expect(grown.tracks.every((track) => !/NaN/.test(track.path))).toBe(true);
    expect(planMap(layout, [], linesOf([]), dated)).toEqual({
      tracks: [],
      stations: [],
    });
  });
});

it("dates a station only from the matching role", () => {
  const years = (id: string) =>
    yearsOf(
      caseStudies.find((study) => study.id === id)!,
      experiences,
    );
  expect(years("workforce-modernization")).toBe("2021 – 2024");
  expect(years("application-modernization")).toBe("2026 – Present");
  expect(years("this-site")).toBe("");
});
