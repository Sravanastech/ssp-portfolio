/**
 * One cutting piece per project: a plain outline of the thing the project is about.
 * Paths are drawn around the origin, roughly 400 units across.
 */
export interface Piece {
  /** What the outline shows, for the artwork's text alternative. */
  shape: string;
  path: string;
  /** Inner lines that are drawn but never filled. */
  detail?: string;
  /** Line style, so pieces differ without relying on colour. */
  dash: string;
  /** Place on the hero sheet (1440 by 640). */
  x: number;
  y: number;
  scale: number;
  turn: number;
}

export const PIECES: Record<string, Piece> = {
  "application-modernization": {
    shape: "a jigsaw piece, for reusable parts",
    path: "M-170-170H-48C-78-242 58-242 28-170H170V-48C242-78 242 58 170 28V170H28C58 98-78 98-48 170H-170V28C-98 58-98-78-170-48Z",
    dash: "",
    x: 925,
    y: 190,
    scale: 0.84,
    turn: 13,
  },
  "quality-inspection": {
    shape: "an apple, for produce inspection",
    path: "M0-112C-48-172-172-152-182-24C-190 108-84 204-34 186C-14 178 14 178 34 186C84 204 190 108 182-24C172-152 48-172 0-112",
    detail: "M0-112C-2-152 14-196 52-222",
    dash: "22 9",
    x: 1325,
    y: 455,
    scale: 0.82,
    turn: -9,
  },
  "workforce-modernization": {
    shape: "a clock, for timekeeping",
    path: "M0-180A180 180 0 1 1 0 180A180 180 0 1 1 0-180Z",
    detail: "M0-112V0L78 46",
    dash: "3 9",
    x: 1112,
    y: 322,
    scale: 1.0,
    turn: 0,
  },
  "ecommerce-shopify-vue": {
    shape: "a shopping bag, for the storefront",
    path: "M-132-92H132L168 192H-168Z",
    detail: "M-66-92V-128A66 66 0 0 1 66-128V-92",
    dash: "28 7 5 7",
    x: 905,
    y: 480,
    scale: 0.8,
    turn: 11,
  },
  "business-web-applications": {
    shape: "an application window, for business web apps",
    path: "M-215-145H215V145H-215Z",
    detail: "M-215-88H215M-172-34H48M-172 24H128M-172 82H-24",
    dash: "13 7",
    x: 1275,
    y: 165,
    scale: 0.84,
    turn: -12,
  },
  "this-site": {
    shape: "a pair of code brackets, for this site",
    path: "M-78-165L-222 0L-78 165L-28 121L-134 0L-28-121ZM78-165L222 0L78 165L28 121L134 0L28-121Z",
    dash: "3 7 18 7",
    x: 1110,
    y: 500,
    scale: 0.86,
    turn: 6,
  },
};

const FALLBACK = PIECES["application-modernization"];
/** Projects added later in the Studio borrow the first outline until they get their own. */
export const pieceFor = (id: string): Piece => PIECES[id] ?? FALLBACK;
