export type Point = readonly [x: number, y: number];

// A cubic Bézier curve: its start, its two control points and its end.
export type Curve = readonly [Point, Point, Point, Point];

export const TILE_SIZE = 100;
export const TILE_CENTER: Point = [TILE_SIZE / 2, TILE_SIZE / 2];

const SAMPLE_STEPS = 64;

function mix([ax, ay]: Point, [bx, by]: Point, share: number): Point {
  return [ax + (bx - ax) * share, ay + (by - ay) * share];
}

// This reads each coordinate by its index, because destructuring a point is slower.
export function distanceBetween(one: Point, other: Point): number {
  return Math.sqrt((one[0] - other[0]) ** 2 + (one[1] - other[1]) ** 2);
}

export function distanceToNearest(
  point: Point,
  others: readonly Point[],
): number {
  return others.reduce(
    (nearest, other) => Math.min(nearest, distanceBetween(point, other)),
    Infinity,
  );
}

export function straightCurve(start: Point, end: Point): Curve {
  return [start, mix(start, end, 1 / 3), mix(start, end, 2 / 3), end];
}

export function quadraticCurve(
  start: Point,
  control: Point,
  end: Point,
): Curve {
  return [start, mix(start, control, 2 / 3), mix(end, control, 2 / 3), end];
}

function turnPointClockwise([x, y]: Point): Point {
  return [TILE_SIZE - y, x];
}

export function turnCurveClockwise([start, first, second, end]: Curve): Curve {
  return [
    turnPointClockwise(start),
    turnPointClockwise(first),
    turnPointClockwise(second),
    turnPointClockwise(end),
  ];
}

export function turnPointsClockwise(points: readonly Point[]): Point[] {
  return points.map(turnPointClockwise);
}

// `time` runs from 0 at the curve's start to 1 at its end, but not evenly along its length.
export function pointAtTime(
  [start, first, second, end]: Curve,
  time: number,
): Point {
  const middle = mix(first, second, time);
  return mix(
    mix(mix(start, first, time), middle, time),
    mix(middle, mix(second, end, time), time),
    time,
  );
}

export function angleDegreesAtTime(curve: Curve, time: number): number {
  const [ax, ay] = pointAtTime(curve, time - 0.001);
  const [bx, by] = pointAtTime(curve, time + 0.001);
  return (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
}

export function samplePoints(curve: Curve): Point[] {
  return Array.from(new Array<Point>(SAMPLE_STEPS + 1).keys(), (step) =>
    pointAtTime(curve, step / SAMPLE_STEPS),
  );
}

export function pointAtShareOfLength(curve: Curve, share: number): Point {
  const points = samplePoints(curve);
  const steps = points
    .slice(1)
    .map((end, index) => ({ start: points[index] ?? end, end }));
  let remaining =
    share *
    steps.reduce(
      (length, { start, end }) => length + distanceBetween(start, end),
      0,
    );
  for (const { start, end } of steps) {
    const stepLength = distanceBetween(start, end);
    if (remaining <= stepLength && stepLength > 0) {
      return mix(start, end, remaining / stepLength);
    }
    remaining -= stepLength;
  }
  return curve[3];
}

function crossesRightOf(point: Point, start: Point, end: Point): boolean {
  if (start[1] > point[1] === end[1] > point[1]) {
    return false;
  }
  const share = (point[1] - start[1]) / (end[1] - start[1]);
  return point[0] < start[0] + share * (end[0] - start[0]);
}

export function isInsidePolygon(
  point: Point,
  corners: readonly Point[],
): boolean {
  let isInside = false;
  let previous = corners.at(-1) ?? point;
  for (const corner of corners) {
    if (crossesRightOf(point, previous, corner)) {
      isInside = !isInside;
    }
    previous = corner;
  }
  return isInside;
}

export function formatNumber(value: number): string {
  return String(Number(value.toFixed(2)));
}

export function formatPoint([x, y]: Point): string {
  return `${formatNumber(x)} ${formatNumber(y)}`;
}

export function polygonPath(corners: readonly Point[]): string {
  return `M${corners.map(formatPoint).join("L")}Z`;
}

// The path's part after its start, so it can follow on from another part.
export function curvePathFromStart([, first, second, end]: Curve): string {
  return `C${[first, second, end].map(formatPoint).join(" ")}`;
}

export function curvePath(curve: Curve): string {
  return `M${formatPoint(curve[0])}${curvePathFromStart(curve)}`;
}
