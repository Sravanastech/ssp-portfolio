/** One bold pictogram per project, drawn on a 48 by 48 grid. */
export interface Pictogram {
  /** Words for the artwork's text alternative. */
  name: string;
  shapes: string;
}

export const PICTOGRAMS: Record<string, Pictogram> = {
  "application-modernization": {
    name: "set of building blocks",
    shapes: "M5 26h17v17H5zM26 26h17v17H26zM5 5h17v17H5zM30 3l15 6-6 15-15-6z",
  },
  "quality-inspection": {
    name: "checked apple",
    shapes:
      "M24 14c4-4 19-5 19 11 0 10-8 20-13 20-3 0-4-2-6-2s-3 2-6 2C13 45 5 35 5 25 5 9 20 10 24 14zM14 27l7 8 13-14-4-4-9 10-3-4zM22 13c0-7 3-10 9-11 0 6-3 10-9 11z",
  },
  "workforce-modernization": {
    name: "clock",
    shapes: "M24 3a21 21 0 1 1 0 42 21 21 0 0 1 0-42zm-3 8v15l11 8 4-5-9-6V11z",
  },
  "ecommerce-shopify-vue": {
    name: "shopping bag",
    shapes:
      "M14 15v-2a10 10 0 0 1 20 0v2h7l3 30H4l3-30zm6 0h8v-2a4 4 0 0 0-8 0z",
  },
  "business-web-applications": {
    name: "application window",
    shapes:
      "M3 7h42v34H3zm5 10v19h32V17zm4 4h11v11H12zm15 0h9v4h-9zm0 7h9v4h-9z",
  },
  "this-site": {
    name: "pair of code brackets",
    shapes: "M17 7l5 6-11 11 11 11-5 6L0 24zM31 7l17 17-17 17-5-6 11-11-11-11z",
  },
};

const FALLBACK: Pictogram = {
  name: "closed box",
  shapes: "M4 10h40v10H4zM7 23h34v18H7zm11 4v5h12v-5z",
};

/** Projects added later in the Studio get the plain box. */
export const pictogramFor = (id: string): Pictogram =>
  PICTOGRAMS[id] ?? FALLBACK;

export function Glyph({ id }: { id: string }) {
  return (
    <svg className="bw-glyph" viewBox="0 0 48 48" aria-hidden="true">
      <path d={pictogramFor(id).shapes} fillRule="evenodd" />
    </svg>
  );
}
