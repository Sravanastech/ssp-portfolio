import { sparkPoints } from "./metrics";

type Props = { values: number[]; className?: string };

const W = 80;
const H = 24;

/** Decorative trend line; the KPI text carries the numbers, so it is hidden from AT. */
export default function Sparkline({ values, className = "" }: Props) {
  if (values.length === 0) return null;
  return (
    <svg
      className={`dash-spark ${className}`}
      viewBox={`-2 -2 ${W + 4} ${H + 4}`}
      aria-hidden="true"
      focusable="false"
      data-testid="sparkline"
    >
      <polyline
        points={sparkPoints(values, W, H)}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
