import type { Point } from "./geometry";

/**
 * The map is drawn by hand on a grid. A trunk runs from 2016 (lower left) to today (upper
 * right); a branch leaves it for work outside an employer. Each project id has a place on
 * the track and a label position that is clear of every line.
 */
export interface Slot {
  on: "trunk" | "branch";
  seg: number;
  at: Point;
  label: Point;
  anchor: "start" | "middle" | "end";
}

export interface Layout {
  viewBox: string;
  trunk: Point[];
  branch: Point[];
  width: number;
  gap: number;
  radius: number;
  slots: Record<string, Slot>;
  /** For projects added later in the Studio. */
  spare: Slot[];
}

const slot = (
  on: Slot["on"],
  seg: number,
  at: Point,
  label: Point,
  anchor: Slot["anchor"] = "start",
): Slot => ({ on, seg, at, label, anchor });

export const WIDE: Layout = {
  viewBox: "0 0 880 730",
  trunk: [
    [110, 1100],
    [110, 620],
    [250, 480],
    [420, 480],
    [560, 340],
    [560, 220],
    [660, 120],
    [790, 120],
    [1600, -690],
  ],
  // Leaves the trunk at the newest employer station before today and heads down.
  branch: [
    [560, 275],
    [560, 340],
    [660, 440],
    [780, 440],
    [840, 500],
    [840, 1300],
  ],
  width: 16,
  gap: 19,
  radius: 42,
  slots: {
    "business-web-applications": slot("trunk", 0, [110, 660], [146, 660]),
    "ecommerce-shopify-vue": slot("trunk", 2, [325, 480], [325, 545], "middle"),
    "workforce-modernization": slot("trunk", 3, [486, 414], [440, 362], "end"),
    "quality-inspection": slot("trunk", 4, [560, 275], [614, 268]),
    "application-modernization": slot("trunk", 6, [720, 120], [690, 182]),
    "this-site": slot("branch", 2, [732, 440], [775, 522], "end"),
  },
  spare: [
    slot("trunk", 0, [110, 725], [146, 725]),
    slot("trunk", 7, [850, 60], [878, 150], "end"),
  ],
};

/** Phones: the same journey, standing up. */
export const NARROW: Layout = {
  viewBox: "0 10 360 530",
  trunk: [
    [52, 900],
    [52, 480],
    [92, 440],
    [92, 310],
    [132, 270],
    [132, 130],
    [172, 90],
    [700, 90],
  ],
  branch: [],
  width: 10,
  gap: 13,
  radius: 24,
  slots: {
    "business-web-applications": slot("trunk", 0, [52, 505], [92, 505]),
    "ecommerce-shopify-vue": slot("trunk", 2, [92, 408], [134, 408]),
    "workforce-modernization": slot("trunk", 2, [92, 340], [134, 340]),
    "quality-inspection": slot("trunk", 4, [132, 232], [174, 232]),
    "application-modernization": slot("trunk", 4, [132, 165], [174, 165]),
    "this-site": slot("trunk", 6, [270, 90], [270, 36], "middle"),
  },
  spare: [slot("trunk", 0, [52, 565], [92, 565])],
};
