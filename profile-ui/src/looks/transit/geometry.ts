/** Octilinear track geometry: parallel lanes, concentric corners, bypasses. */
export type Point = readonly [number, number];
interface Vertex {
  at: Point;
  radius: number;
}

const add = (a: Point, b: Point, k = 1): Point => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
];
const length = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const direction = (a: Point, b: Point): Point => {
  const size = length(a, b) || 1;
  return [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
};
/** Right-hand side of the direction of travel (y grows downwards). */
export const normal = (u: Point): Point => [-u[1], u[0]];

/** Distance travelled along the route to a point lying on segment `seg`. */
export function distanceTo(route: Point[], seg: number, at: Point): number {
  let total = 0;
  for (let i = 0; i < seg; i += 1) total += length(route[i], route[i + 1]);
  return total + length(route[seg], at);
}

export const routeLength = (route: Point[]) =>
  distanceTo(route, route.length - 2, route[route.length - 1]);

/** Where lane `d` turns at interior vertex `i`. */
function corner(route: Point[], i: number, d: number): Point {
  const a = normal(direction(route[i - 1], route[i]));
  const b = normal(direction(route[i], route[i + 1]));
  const k = d / (1 + a[0] * b[0] + a[1] * b[1]);
  return add(route[i], add(a, b), k);
}

export interface Halt {
  seg: number;
  at: Point;
}

/**
 * One lane of the route between two halts, or between the route's ends.
 */
export function laneTrack(
  route: Point[],
  d: number,
  from: Halt | null,
  to: Halt | null,
  radius: number,
): string {
  const first = from?.seg ?? 0;
  const last = to?.seg ?? route.length - 2;
  const on = (halt: Halt): Point =>
    add(halt.at, normal(direction(route[halt.seg], route[halt.seg + 1])), d);
  const points: Vertex[] = [
    { at: from ? on(from) : corner0(route, d), radius: 0 },
  ];
  for (let seg = first; seg <= last; seg += 1) {
    if (seg < last) {
      const u = direction(route[seg], route[seg + 1]);
      const v = direction(route[seg + 1], route[seg + 2]);
      const turn = Math.sign(u[0] * v[1] - u[1] * v[0]);
      points.push({
        at: corner(route, seg + 1, d),
        radius: radius - turn * d,
      });
    }
  }
  const end = route.length - 1;
  points.push({
    at: to
      ? on(to)
      : add(route[end], normal(direction(route[end - 1], route[end])), d),
    radius: 0,
  });
  return rounded(points);
}

const corner0 = (route: Point[], d: number) =>
  add(route[0], normal(direction(route[0], route[1])), d);

const fix = (p: Point) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;

function rounded(points: Vertex[]): string {
  let path = `M${fix(points[0].at)}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const { at, radius } = points[i];
    const u = direction(points[i - 1].at, at);
    const v = direction(at, points[i + 1].at);
    const angle = Math.acos(
      Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])),
    );
    if (angle < 0.01) continue;
    const half = Math.tan(angle / 2);
    const cut = Math.min(
      radius * half,
      length(points[i - 1].at, at) / 2,
      length(at, points[i + 1].at) / 2,
    );
    const sweep = u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0;
    const r = (cut / half).toFixed(1);
    path += `L${fix(add(at, u, -cut))}A${r} ${r} 0 0 ${sweep} ${fix(add(at, v, cut))}`;
  }
  return `${path}L${fix(points[points.length - 1].at)}`;
}
