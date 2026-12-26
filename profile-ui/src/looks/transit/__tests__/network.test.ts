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
  const { stations, tracks } = planMap(layout, caseStudies, lines);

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

  it("survives projects the Studio adds, and none at all", () => {
    const more = [...caseStudies, added(1), added(2), added(3)];
    const grown = planMap(layout, more, linesOf(more));
    expect(grown.stations.map((item) => item.study.id)).toContain("added-1");
    expect(grown.tracks.every((track) => !/NaN/.test(track.path))).toBe(true);
    expect(planMap(layout, [], linesOf([]))).toEqual({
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
