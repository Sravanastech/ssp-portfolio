import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { DayPoint } from "@/api/insightsApi";
import { barHeights, formatDay, niceMax, sum, yTicks } from "./metrics";

export type ChartSeries = {
  key: string;
  name: string;
  unit: [string, string];
  points: DayPoint[];
  colorClass: string;
  kind: "bar" | "line";
};

type Props = {
  title: string;
  series: ChartSeries[];
  height?: number;
};

const M = { top: 10, right: 8, bottom: 24, left: 30 };

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setW(next);
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const plural = (n: number, unit: [string, string]) =>
  `${n.toLocaleString()} ${n === 1 ? unit[0] : unit[1]}`;

/**
 * Inline-SVG daily chart: first series draws bars (or a line when kind is line), extra series
 * overlay as lines. One tab stop; arrow keys move between days; a data table is one click away.
 */
export default function TrendChart({ title, series, height = 220 }: Props) {
  const uid = useId();
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const [focusIdx, setFocusIdx] = useState(0);
  const [table, setTable] = useState(false);
  const days = series[0]?.points ?? [];
  const n = days.length;
  const total = series.map((s) => sum(s.points.map((p) => p.count)));
  const allZero = total.every((t) => t === 0);
  const max = niceMax(
    Math.max(0, ...series.flatMap((s) => s.points.map((p) => p.count))),
  );
  const ticks = yTicks(max);
  const plotW = Math.max(40, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const band = n > 0 ? plotW / n : plotW;
  const xMid = (i: number) => M.left + band * i + band / 2;
  const yAt = (v: number) => M.top + plotH - (v / max) * plotH;
  const labelEvery = Math.max(
    1,
    Math.ceil(n / Math.max(2, Math.floor(plotW / 72))),
  );
  const barW = Math.min(22, Math.max(2, band - 2));
  const descId = `${uid}-desc`;
  const shown = active ?? null;

  const onKey = (e: KeyboardEvent) => {
    const step =
      e.key === "ArrowRight"
        ? 1
        : e.key === "ArrowLeft"
          ? -1
          : e.key === "Home"
            ? -n
            : e.key === "End"
              ? n
              : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.min(n - 1, Math.max(0, focusIdx + step));
    setFocusIdx(next);
    setActive(next);
    (e.currentTarget as HTMLElement)
      .querySelector<SVGGElement>(`[data-idx="${next}"]`)
      ?.focus();
  };

  const label = (i: number) =>
    `${formatDay(days[i].date, true)}: ` +
    series.map((s) => plural(s.points[i]?.count ?? 0, s.unit)).join(", ");

  const barSeries = series.filter((s) => s.kind === "bar");
  const lineSeries = series.filter((s) => s.kind === "line");
  const bars = barSeries.map((s) =>
    barHeights(
      s.points.map((p) => p.count),
      plotH,
      max,
    ),
  );

  return (
    <figure
      className="dash-chart"
      aria-labelledby={`${uid}-t`}
      aria-describedby={descId}
    >
      <figcaption className="dash-chart-head">
        <span id={`${uid}-t`} className="dash-chart-title">
          {title}
        </span>
        {series.length > 1 && (
          <ul className="dash-legend" aria-label="Legend">
            {series.map((s) => (
              <li key={s.key}>
                <span
                  className={`dash-key dash-key--${s.kind} ${s.colorClass}`}
                  aria-hidden="true"
                />
                {s.name}
                <span className="dash-legend-n">
                  {total[series.indexOf(s)].toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </figcaption>
      <p id={descId} className="dash-sr">
        {series
          .map((s, i) => `${s.name}: ${total[i].toLocaleString()} in total`)
          .join("; ")}{" "}
        from {n ? formatDay(days[0].date) : "n/a"} to{" "}
        {n ? formatDay(days[n - 1].date) : "n/a"}. Use the arrow keys to read
        each day, or open the data table.
      </p>
      <div className="dash-plot" ref={ref} style={{ height }}>
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="group"
          aria-label={`${title}, daily chart`}
          onKeyDown={onKey}
          onMouseLeave={() => setActive(null)}
        >
          <title>{title}</title>
          {ticks.map((t) => (
            <g key={t}>
              <line
                className="dash-grid"
                x1={M.left}
                x2={width - M.right}
                y1={yAt(t)}
                y2={yAt(t)}
              />
              <text
                className="dash-axis"
                x={M.left - 6}
                y={yAt(t) + 4}
                textAnchor="end"
              >
                {t.toLocaleString()}
              </text>
            </g>
          ))}
          {days.map((p, i) =>
            i % labelEvery === 0 ? (
              <text
                key={p.date}
                className="dash-axis"
                x={xMid(i)}
                y={height - 6}
                textAnchor="middle"
              >
                {formatDay(p.date)}
              </text>
            ) : null,
          )}
          {barSeries.map((s, si) =>
            s.points.map((p, i) =>
              bars[si][i] > 0 ? (
                <rect
                  key={p.date}
                  className={`dash-bar ${s.colorClass}${shown === i ? " is-active" : ""}`}
                  x={xMid(i) - barW / 2}
                  y={M.top + plotH - bars[si][i]}
                  width={barW}
                  height={bars[si][i]}
                  rx={Math.min(3, barW / 2)}
                />
              ) : null,
            ),
          )}
          {lineSeries.map((s) => (
            <g key={s.key} className={s.colorClass}>
              <polyline
                className="dash-line"
                fill="none"
                points={s.points
                  .map((p, i) => `${xMid(i)},${yAt(p.count)}`)
                  .join(" ")}
              />
              {s.points.map((p, i) =>
                p.count > 0 || shown === i ? (
                  <circle
                    key={p.date}
                    className="dash-dot"
                    cx={xMid(i)}
                    cy={yAt(p.count)}
                    r={n > 45 ? 2.5 : 4}
                  />
                ) : null,
              )}
            </g>
          ))}
          {shown !== null && (
            <line
              className="dash-cross"
              x1={xMid(shown)}
              x2={xMid(shown)}
              y1={M.top}
              y2={M.top + plotH}
            />
          )}
          {days.map((p, i) => (
            <g
              key={p.date}
              data-idx={i}
              role="img"
              aria-label={label(i)}
              tabIndex={i === focusIdx ? 0 : -1}
              onFocus={() => {
                setFocusIdx(i);
                setActive(i);
              }}
              onBlur={() => setActive(null)}
              onMouseEnter={() => setActive(i)}
              className="dash-hit"
            >
              <rect
                x={M.left + band * i}
                y={M.top}
                width={band}
                height={plotH}
                fill="transparent"
              />
            </g>
          ))}
        </svg>
        {allZero && (
          <p className="dash-plot-empty">No activity in this period.</p>
        )}
        {shown !== null && days[shown] && (
          <div
            className="dash-tip"
            role="presentation"
            style={{ left: Math.min(Math.max(xMid(shown), 70), width - 70) }}
          >
            <strong>{formatDay(days[shown].date, true)}</strong>
            {series.map((s) => (
              <span key={s.key}>
                <span
                  className={`dash-key dash-key--${s.kind} ${s.colorClass}`}
                  aria-hidden="true"
                />
                {plural(s.points[shown]?.count ?? 0, s.unit)}
              </span>
            ))}
          </div>
        )}
      </div>
      <button
        type="button"
        className="dash-link-btn"
        aria-expanded={table}
        aria-controls={`${uid}-table`}
        onClick={() => setTable((v) => !v)}
      >
        {table ? "Hide data table" : "Show data table"}
      </button>
      {table && (
        <div
          className="dash-table-wrap"
          id={`${uid}-table`}
          tabIndex={0}
          role="region"
          aria-label={`${title} data`}
        >
          <table className="dash-table">
            <caption className="dash-sr">{title}, one row per day</caption>
            <thead>
              <tr>
                <th scope="col">Day</th>
                {series.map((s) => (
                  <th scope="col" key={s.key}>
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((p, i) => (
                <tr key={p.date}>
                  <th scope="row">{formatDay(p.date, true)}</th>
                  {series.map((s) => (
                    <td key={s.key}>
                      {(s.points[i]?.count ?? 0).toLocaleString()}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  );
}
