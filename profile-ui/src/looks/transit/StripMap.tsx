import { useSiteContent } from "@/content/siteContentContext";
import { colorOf, linesOf } from "./network";

const MAX_STOPS = 5;

/** One project's own line: its technologies are the stops. */
export default function StripMap({ id }: { id: string }) {
  const { caseStudies } = useSiteContent();
  const study = caseStudies.find((item) => item.id === id);
  const lines = linesOf(caseStudies);
  const color = colorOf(study, lines);
  const main = lines.find((line) => line.color === color)?.tech;
  const stops = [
    ...(main ? [main] : []),
    ...(study?.technologies.filter((tech) => tech !== main) ?? []),
  ].slice(0, MAX_STOPS);
  const label = `Strip map of ${study?.name ?? "this project"}: ${stops.join(", ")}.`;
  const gap = 256 / Math.max(1, stops.length - 1);
  // The line steps across once, on 45 degrees, halfway down.
  const bend = Math.ceil(stops.length / 2);
  const y = (i: number) => (stops.length === 1 ? 160 : 32 + i * gap);
  const x = (i: number) => (i < bend ? 40 : 76);
  const turn = stops.length > 1 ? (y(bend - 1) + y(bend)) / 2 : 250;
  const track = `M40 -40V${turn - 26}Q40 ${turn - 18} 46 ${turn - 12}L70 ${turn + 12}Q76 ${turn + 18} 76 ${turn + 26}V360`;

  return (
    <div className="project-art tm-strip" data-tm-line={color}>
      <svg viewBox="0 0 400 320" role="img" aria-label={label} data-art={id}>
        <title>{label}</title>
        <g aria-hidden="true">
          <path className="tm-strip-rail" d={track} />
          {stops.map((tech, i) => (
            <g key={tech}>
              <circle
                className="tm-strip-stop"
                cx={x(i)}
                cy={y(i)}
                r={i === 0 ? 17 : 12}
                data-first={i === 0 || undefined}
              />
              <text className="tm-strip-name" x={x(i) + 36} y={y(i) + 10}>
                {tech}
              </text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
