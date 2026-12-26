import type { SiteContent } from "@/content/siteContentContext";
import {
  direction,
  distanceTo,
  laneTrack,
  normal,
  routeLength,
  type Halt,
} from "./geometry";
import type { Layout, Slot } from "./layouts";
import type { Line } from "./network";

type Study = SiteContent["caseStudies"][number];

export interface Station {
  study: Study;
  slot: Slot;
  stops: Line[];
  /** Capsules across the lanes that stop here. */
  capsules: string[];
  /** When the drawing line reaches it, 0 to 1. */
  arrival: number;
}

export interface Track {
  line: Line;
  path: string;
  from: number;
  to: number;
}

/** Lays the lines and stations of one layout. Pure, so it can be reasoned about. */
export function planMap(layout: Layout, studies: Study[], lines: Line[]) {
  const spare = [...layout.spare];
  const placed = studies.flatMap((study) => {
    const slot = layout.slots[study.id] ?? spare.shift();
    return slot ? [{ study, slot }] : [];
  });
  const routes = { trunk: layout.trunk, branch: layout.branch };
  const total = routeLength(layout.trunk);
  // The branch leaves the trunk from a point on the trunk, so it shares the trunk's clock.
  const fork = layout.branch.length
    ? distanceTo(layout.trunk, 4, layout.branch[0])
    : 0;
  const when = (slot: Slot) =>
    ((slot.on === "branch" ? fork : 0) +
      distanceTo(routes[slot.on], slot.seg, slot.at)) /
    total;
  const clock = (value: number) => Math.min(1, Math.max(0, value));
  const stopsAt = (study: Study) =>
    lines.filter((line) => study.technologies.includes(line.tech));

  const trunk = placed.filter(({ slot }) => slot.on === "trunk");
  const newest = Math.max(0, ...trunk.map(({ slot }) => when(slot)));
  // A line that passes stations without stopping rides the outside (left) lane, set a
  // little apart so no station marker reaches it.
  const skips = (line: Line) => {
    const served = trunk
      .map(({ study, slot }) => ({
        yes: study.technologies.includes(line.tech),
        at: when(slot),
      }))
      .sort((a, b) => a.at - b.at);
    const first = served.findIndex((item) => item.yes);
    const last = served.map((item) => item.yes).lastIndexOf(true);
    return served.slice(first, last + 1).filter((item) => !item.yes).length;
  };
  const order = [...lines].sort((a, b) => skips(b) - skips(a));
  const offset = new Map(
    order.map((line, i) => [
      line.tech,
      (i - (order.length - 1) / 2) * layout.gap,
    ]),
  );

  const tracks: Track[] = [];
  for (const line of order) {
    const d = offset.get(line.tech)!;
    for (const name of ["branch", "trunk"] as const) {
      const here = placed
        .filter(({ slot }) => slot.on === name)
        .sort((a, b) => when(a.slot) - when(b.slot));
      const served = here.filter(({ study }) =>
        study.technologies.includes(line.tech),
      );
      if (!served.length) continue;
      const start: Halt | null = name === "branch" ? null : served[0].slot;
      const end = served[served.length - 1].slot;
      // A line still running at the newest stop carries on off the map.
      const open = name === "branch" || when(end) >= newest;
      tracks.push({
        line,
        path: laneTrack(
          routes[name],
          // The branch heads back down, so its lanes mirror to stay joined to the trunk.
          name === "branch" ? -d : d,
          start,
          open ? null : end,
          layout.radius,
        ),
        from: clock(name === "branch" ? fork / total : when(served[0].slot)),
        to: clock(open ? 1 : when(end)),
      });
    }
  }

  const stations: Station[] = placed.map(({ study, slot }) => {
    const route = routes[slot.on];
    const n = normal(direction(route[slot.seg], route[slot.seg + 1]));
    const side = slot.on === "branch" ? -1 : 1;
    const stops = stopsAt(study);
    const lanes = stops.map((line) => offset.get(line.tech)! * side);
    if (!lanes.length) lanes.push(0);
    lanes.sort((a, b) => a - b);
    const groups: number[][] = [];
    for (const lane of lanes) {
      const group = groups[groups.length - 1];
      if (group && lane - group[group.length - 1] <= layout.gap * 1.5)
        group.push(lane);
      else groups.push([lane]);
    }
    const point = (d: number) =>
      `${(slot.at[0] + n[0] * d).toFixed(1)} ${(slot.at[1] + n[1] * d).toFixed(1)}`;
    return {
      study,
      slot,
      stops,
      capsules: groups.map(
        (group) =>
          `M${point(group[0])}L${point(group[group.length - 1] + 0.01)}`,
      ),
      arrival: clock(when(slot)),
    };
  });
  return { tracks, stations };
}
