import {
  useMemo,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import PrefetchLink from "@/components/PrefetchLink";
import { useSiteContent } from "@/content/siteContentContext";
import { projectPath } from "@/data/siteSettings";
import { NARROW, WIDE } from "./layouts";
import { linesOf, shortName, yearsOf, type Line } from "./network";
import { planMap, type Station } from "./plan";

const PHONE = "(max-width: 700px)";

function usePhone() {
  return useSyncExternalStore(
    (change) => {
      const query = window.matchMedia?.(PHONE);
      query?.addEventListener("change", change);
      return () => query?.removeEventListener("change", change);
    },
    () => window.matchMedia?.(PHONE).matches ?? false,
    () => false,
  );
}

const colorVar = (line: Line) => `var(--tm-line-${line.color})`;

function Stop({
  station,
  years,
  width,
  faded,
  onPoint,
}: {
  station: Station;
  years: string;
  width: number;
  faded: boolean;
  onPoint: (id: string | null) => void;
}) {
  const { study, slot, stops, capsules, arrival, label: spot } = station;
  const name = shortName(study.organization);
  const { x, y, anchor } = spot;
  const lean = { start: 1, middle: 0, end: -1 }[anchor];
  const middle = x + lean * width * 2.4; // Roughly half a name along.
  const label = [
    name,
    years,
    study.name,
    stops.length
      ? `Lines: ${stops.map((line) => line.tech).join(", ")}`
      : undefined,
  ]
    .filter(Boolean)
    .join(". ");
  return (
    <g
      className="tm-stop"
      data-faded={faded || undefined}
      style={{ "--tm-at": arrival } as CSSProperties}
    >
      <PrefetchLink
        to={projectPath(study)}
        aria-label={label}
        onPointerEnter={() => onPoint(study.id)}
        onPointerLeave={() => onPoint(null)}
        onFocus={() => onPoint(study.id)}
        onBlur={() => onPoint(null)}
      >
        {/* Joins marker and name into one target, with no dead gap between them. */}
        <path
          className="tm-reach"
          d={`M${slot.at[0]} ${slot.at[1]}L${middle} ${y}`}
          strokeWidth={width * 1.8}
        />
        <g className="tm-node">
          {capsules.map((d) => (
            <g key={d} data-none={stops.length === 0 || undefined}>
              <path
                className="tm-capsule-ring"
                d={d}
                strokeWidth={width + 11}
              />
              <path className="tm-capsule" d={d} strokeWidth={width + 2} />
            </g>
          ))}
          <circle
            className="tm-hit"
            cx={slot.at[0]}
            cy={slot.at[1]}
            r={width * 2}
          />
        </g>
        <text className="tm-name" x={x} y={y} textAnchor={anchor}>
          {name}
        </text>
        {years && (
          <text className="tm-years" x={x} y={y} dy="1.3em" textAnchor={anchor}>
            {years}
          </text>
        )}
      </PrefetchLink>
    </g>
  );
}

/** The career as a network, with the line bullets as its key. */
export default function TransitMap() {
  const { caseStudies, experiences } = useSiteContent();
  const layout = usePhone() ? NARROW : WIDE;
  const lines = useMemo(() => linesOf(caseStudies), [caseStudies]);
  const map = useMemo(
    () =>
      planMap(
        layout,
        caseStudies,
        lines,
        (study) => yearsOf(study, experiences) !== "",
      ),
    [layout, caseStudies, experiences, lines],
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const station = map.stations.find((item) => item.study.id === pointed);
  const lit = station?.stops.length
    ? station.stops.map((line) => line.tech)
    : chosen && lines.some((line) => line.tech === chosen)
      ? [chosen]
      : null;

  return (
    <>
      <nav className="tm-map" aria-label="Project map" data-key="">
        <svg
          viewBox={layout.viewBox}
          preserveAspectRatio="xMidYMid meet"
          data-phone={layout === NARROW || undefined}
        >
          <g aria-hidden="true">
            {map.tracks.map((track, index) => (
              <g
                key={index}
                className="tm-track"
                data-apart={track.apart || undefined}
                data-faded={
                  (lit && !lit.includes(track.line.tech)) || undefined
                }
                style={
                  {
                    color: colorVar(track.line),
                    "--tm-from": track.from,
                    "--tm-span": Math.max(0.05, track.to - track.from),
                  } as CSSProperties
                }
              >
                <path
                  className="tm-casing"
                  d={track.path}
                  pathLength="1"
                  strokeWidth={layout.width + 3}
                />
                <path
                  className="tm-rail"
                  d={track.path}
                  pathLength="1"
                  strokeWidth={layout.width}
                />
              </g>
            ))}
          </g>
          {map.stations.map((item) => (
            <Stop
              key={item.study.id}
              station={item}
              years={yearsOf(item.study, experiences)}
              width={layout.width}
              faded={
                pointed
                  ? pointed !== item.study.id
                  : !!lit && !item.stops.some((line) => lit.includes(line.tech))
              }
              onPoint={setPointed}
            />
          ))}
        </svg>
      </nav>
      <ul className="tm-legend" role="list" aria-label="Lines on the map">
        {lines.map((line) => (
          <li key={line.tech}>
            <button
              type="button"
              aria-pressed={chosen === line.tech}
              data-dim={(lit && !lit.includes(line.tech)) || undefined}
              onClick={() => setChosen(chosen === line.tech ? null : line.tech)}
            >
              <span
                className={`tm-bullet tm-bullet-${line.color}`}
                aria-hidden="true"
              >
                {line.letter}
              </span>
              <span data-tm-word="">{line.tech}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
