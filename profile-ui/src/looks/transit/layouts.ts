import type { Point } from "./geometry";

/**
 * The map is drawn by hand on a grid. The trunk runs from 2016 (lower left) to today (upper
 * right) and carries every dated project. Work with no date sits on its own short stretch,
 * joined to nothing, so the drawing claims no timing for it.
 *
 * Segments are long enough for both corner radii on every lane, so bends stay concentric.
 */
export interface Slot {
  seg: number;
  at: Point;
  /** Where the label sits, always the same distance from the station marker. */
  side: "right" | "below" | "upper-left";
}

export interface Layout {
  viewBox: string;
  trunk: Point[];
  /** The detached stretch for undated work. */
  apart: Point[];
  width: number;
  gap: number;
  radius: number;
  /** Station name size, in map units. */
  type: number;
  slots: Record<string, Slot>;
  /** For dated projects added later in the Studio. */
  spare: Slot[];
  apartSlot: Slot;
}

const slot = (seg: number, at: Point, side: Slot["side"]): Slot => ({
  seg,
  at,
  side,
});

export const WIDE: Layout = {
  viewBox: "0 0 862 820",
  trunk: [
    [90, 1500],
    [90, 360],
    [230, 220],
    [450, 220],
    [560, 110],
    [800, 110],
    [1200, -290],
  ],
  apart: [
    [430, 580],
    [690, 580],
    [1100, 990],
  ],
  width: 25,
  gap: 30,
  radius: 90,
  type: 25,
  slots: {
    "business-web-applications": slot(0, [90, 700], "right"),
    "ecommerce-shopify-vue": slot(0, [90, 480], "right"),
    "workforce-modernization": slot(2, [325, 220], "below"),
    "quality-inspection": slot(3, [505, 165], "upper-left"),
    "application-modernization": slot(4, [712, 110], "below"),
  },
  spare: [slot(0, [90, 590], "right"), slot(0, [90, 795], "right")],
  apartSlot: slot(0, [566, 580], "below"),
};

/** Phones: the same journey, standing up. */
export const NARROW: Layout = {
  viewBox: "0 0 360 660",
  trunk: [
    [56, 900],
    [56, 360],
    [102, 314],
    [102, 170],
    [148, 124],
    [148, 60],
    [208, 0],
    [500, -292],
  ],
  apart: [
    [92, 580],
    [600, 580],
  ],
  width: 13,
  gap: 16,
  radius: 46,
  type: 19,
  slots: {
    "business-web-applications": slot(0, [56, 480], "right"),
    "ecommerce-shopify-vue": slot(0, [56, 412], "right"),
    "workforce-modernization": slot(2, [102, 278], "right"),
    "quality-inspection": slot(2, [102, 218], "right"),
    "application-modernization": slot(4, [148, 92], "right"),
  },
  spare: [slot(0, [56, 540], "right")],
  apartSlot: slot(0, [150, 580], "below"),
};
