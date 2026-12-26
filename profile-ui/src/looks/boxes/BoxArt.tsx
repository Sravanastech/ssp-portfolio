import { useSiteContent } from "@/content/siteContentContext";
import { pictogramFor } from "./pictograms";

/** Width, height and depth of each project's box, and how far its lid stands open. */
const SHAPES: Record<string, [number, number, number, number]> = {
  "application-modernization": [230, 130, 150, 34],
  "quality-inspection": [180, 150, 130, 44],
  "workforce-modernization": [200, 118, 180, 28],
  "ecommerce-shopify-vue": [160, 176, 110, 36],
  "business-web-applications": [256, 108, 130, 40],
  "this-site": [190, 140, 164, 52],
};

/** Stable, different proportions for a project that was added later. */
function shapeFor(id: string): [number, number, number, number] {
  if (SHAPES[id]) return SHAPES[id];
  const seed = [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return [170 + (seed % 70), 112 + (seed % 50), 120 + (seed % 60), 36];
}

const points = (list: [number, number][]) =>
  list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** The project's own box, seen from the front corner, lid ajar. */
export default function BoxArt({ id }: { id: string }) {
  const { caseStudies } = useSiteContent();
  const study = caseStudies.find((item) => item.id === id);
  const glyph = pictogramFor(id);
  const label = `Illustration: a board box with its lid ajar, labelled with a ${glyph.name}${study ? ` for ${study.name.split(":")[0]}` : ""}.`;
  const [w, h, depth, ajar] = shapeFor(id);
  // Depth runs up and to the right; the light comes from the upper left.
  const dx = depth * 0.72;
  const dy = -depth * 0.4;
  const left = -(w + dx) / 2;
  const top = -(h + dy - ajar) / 2;
  const a: [number, number] = [left, top];
  const b: [number, number] = [left + w, top];
  const back = ([x, y]: [number, number]): [number, number] => [x + dx, y + dy];
  const down = ([x, y]: [number, number], by: number): [number, number] => [
    x,
    y + by,
  ];
  // The lid hinges on the back edge and lifts at the front, overhanging the base.
  const la: [number, number] = [a[0] - 9, a[1] - ajar];
  const lb: [number, number] = [b[0] + 6, b[1] - ajar];
  const hinge = (p: [number, number], x: number): [number, number] => [
    p[0] + dx + x,
    p[1] + dy - 6,
  ];
  const lip = 26;
  const side = Math.min(w - 40, 132);
  const tall = Math.min(h - 40, 84);

  return (
    <div className="project-art bw-art">
      <svg viewBox="-190 -150 380 300" role="img" aria-label={label}>
        <title>{label}</title>
        <g aria-hidden="true" data-art={id}>
          <polygon
            className="bw-floor"
            points={points([
              down(a, h),
              down(b, h),
              down(back(b), h),
              down(back(b), h + 14),
              down(b, h + 16),
              down(a, h + 16),
            ])}
          />
          <polygon
            className="bw-inside"
            points={points([a, b, back(b), back(a)])}
          />
          <polygon
            className="bw-face"
            points={points([a, b, down(b, h), down(a, h)])}
          />
          <polygon
            className="bw-flank"
            points={points([b, back(b), down(back(b), h), down(b, h)])}
          />
          <rect
            className="bw-ticket"
            x={left + (w - side) / 2}
            y={top + (h - tall) / 2 + 8}
            width={side}
            height={tall}
          />
          <svg
            x={left + (w - side) / 2 + (side - tall * 0.76) / 2}
            y={top + (h - tall) / 2 + 8 + tall * 0.12}
            width={tall * 0.76}
            height={tall * 0.76}
            viewBox="0 0 48 48"
          >
            <path className="bw-mark" d={glyph.shapes} fillRule="evenodd" />
          </svg>
          <polygon
            className="bw-top"
            points={points([la, lb, hinge(b, 6), hinge(a, -9)])}
          />
          <polygon
            className="bw-front-lip"
            points={points([la, lb, down(lb, lip), down(la, lip)])}
          />
          <polygon
            className="bw-side-lip"
            points={points([
              lb,
              hinge(b, 6),
              down(hinge(b, 6), lip),
              down(lb, lip),
            ])}
          />
          <path
            className="bw-board"
            d={`M${points([la])}L${points([lb])}L${points([hinge(b, 6)])}`}
          />
        </g>
      </svg>
    </div>
  );
}
