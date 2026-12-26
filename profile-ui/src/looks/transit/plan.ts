import type { SiteContent } from "@/content/siteContentContext";
import {
  direction,
  distanceTo,
  laneTrack,
  normal,
  routeLength,
  type Halt,
  type Point,
} from "./geometry";
import type { Layout, Slot } from "./layouts";
import type { Line } from "./network";

type Study = SiteContent["caseStudies"][number];

/** Space between a station marker and its label. */
const GAP = 14;

export interface Station {
  study: Study;
  slot: Slot;
  stops: Line[];
  /** Capsules across the lanes that stop here. */
  capsules: string[];
  /** Position of the name; the years go on the line under it. */
  label: { x: number; y: number; anchor: "start" | "middle" | "end" };
  /** When the drawing line reaches it, 0 to 1. */
  arrival: number;
}

export interface Track {
  line: Line;
  path: string;
  /** Lane offset from the route's centre, for concentric bends. */
  lane: number;
  apart: boolean;
  from: number;
  to: number;
}

/** Label beside the marker: the marker's own reach in that direction, plus one fixed gap. */
function labelFor(
  slot: Slot,
  n: Point,
  lanes: number[],
  layout: Layout,
  dated: boolean,
): Station["label"] {
  const [x, y] = slot.at;
  const radius = (layout.width + 11) / 2;
  const reach = (s: Point) =>
    Math.max(...lanes.map((d) => (n[0] * s[0] + n[1] * s[1]) * d)) + radius;
  if (slot.side === "right")
    return {
      x: x + reach([1, 0]) + GAP,
      y: y + (dated ? -2 : layout.type * 0.36),
      anchor: "start",
    };
  if (slot.side === "below")
    return {
      x,
      y: y + reach([0, 1]) + GAP + layout.type * 0.72,
      anchor: "middle",
    };
  const out = (reach([-Math.SQRT1_2, -Math.SQRT1_2]) + GAP) * Math.SQRT1_2;
  return {
    x: x - out,
    y: y - out - (dated ? layout.type * 0.95 : 0),
    anchor: "end",
  };
}

/** Lays the lines and stations of one layout. Pure, so it can be reasoned about. */
export function planMap(
  layout: Layout,
  studies: Study[],
  lines: Line[],
  dated: (study: Study) => boolean,
) {
  const spare = [...layout.spare];
  const apart = studies.find((study) => !dated(study));
  const trunk = studies.filter(dated).flatMap((study) => {
    const slot = layout.slots[study.id] ?? spare.shift();
    return slot ? [{ study, slot }] : [];
  });
  const clock = (value: number) => Math.min(1, Math.max(0, value));
  const total = routeLength(layout.trunk);
  const reached = (slot: Slot) => distanceTo(layout.trunk, slot.seg, slot.at);
  const first = Math.min(total, ...trunk.map(({ slot }) => reached(slot)));
  const when = (slot: Slot) =>
    clock((reached(slot) - first) / (total - first || 1));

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
    const from = served.findIndex((item) => item.yes);
    const last = served.map((item) => item.yes).lastIndexOf(true);
    return served.slice(from, last + 1).filter((item) => !item.yes).length;
  };
  const order = [...lines].sort((a, b) => skips(b) - skips(a));
  const offset = new Map(
    order.map((line, i) => [
      line.tech,
      (i - (order.length - 1) / 2 - (skips(line) ? 0.45 : 0)) * layout.gap,
    ]),
  );

  const tracks: Track[] = [];
  for (const line of order) {
    const lane = offset.get(line.tech)!;
    const served = trunk
      .filter(({ study }) => study.technologies.includes(line.tech))
      .sort((a, b) => when(a.slot) - when(b.slot));
    if (!served.length) continue;
    const start: Halt = served[0].slot;
    const end = served[served.length - 1].slot;
    // A line still running at the newest stop carries on off the map.
    const open = when(end) >= newest;
    tracks.push({
      line,
      lane,
      apart: false,
      path: laneTrack(
        layout.trunk,
        lane,
        start,
        open ? null : end,
        layout.radius,
      ),
      from: when(served[0].slot),
      to: open ? 1 : when(end),
    });
  }

  // The detached stretch keeps the same left-to-right order, packed together.
  const own = apart
    ? order.filter((line) => apart.technologies.includes(line.tech))
    : [];
  const packed = new Map(
    own.map((line, i) => [line.tech, (i - (own.length - 1) / 2) * layout.gap]),
  );
  for (const line of own) {
    const lane = packed.get(line.tech)!;
    tracks.push({
      line,
      lane,
      apart: true,
      path: laneTrack(layout.apart, lane, null, null, layout.radius),
      from: 0.7,
      to: 1,
    });
  }

  const placed = [
    ...trunk.map((item) => ({ ...item, route: layout.trunk, map: offset })),
    ...(apart
      ? [
          {
            study: apart,
            slot: layout.apartSlot,
            route: layout.apart,
            map: packed,
          },
        ]
      : []),
  ];
  const stations: Station[] = placed.map(({ study, slot, route, map }) => {
    const n = normal(direction(route[slot.seg], route[slot.seg + 1]));
    const stops = lines.filter((line) =>
      study.technologies.includes(line.tech),
    );
    const lanes = stops.map((line) => map.get(line.tech)!);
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
      label: labelFor(slot, n, lanes, layout, dated(study)),
      arrival: route === layout.apart ? 0.85 : when(slot),
    };
  });
  return { tracks, stations };
}
