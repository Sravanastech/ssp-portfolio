import { mosaicPaths } from "./mosaicPaths";

/** A string map drawn as one SVG path per colour. */
export default function Mosaic({
  map,
  label,
  id,
  align = "xMidYMid",
  fit = "meet",
}: {
  map: readonly string[];
  label: string;
  id?: string;
  align?: string;
  fit?: "meet" | "slice";
}) {
  return (
    <svg
      viewBox={`0 0 ${map[0].length} ${map.length}`}
      preserveAspectRatio={`${align} ${fit}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
      data-art={id}
    >
      {mosaicPaths(map).map(([colour, d]) => (
        <path key={colour} className={`tt-ink-${colour}`} d={d} />
      ))}
    </svg>
  );
}
