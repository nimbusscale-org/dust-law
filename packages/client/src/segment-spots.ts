import type { BorderPosition, Tile } from "@dust-law/engine/src/tile.js";
import {
  distanceBetween,
  samplePoints,
  TILE_CENTER,
  TILE_SIZE,
  type Point,
} from "./tile-geometry.js";
import { EDGE_MIDDLES, type TileLayout } from "./tile-layout.js";
import { JUNCTION_RADIUS, ROAD_WIDTH, WALL_WIDTH } from "./tile-sizes.js";

export interface Placement {
  readonly center: Point;
  readonly scale: number;
}

export interface Disc {
  readonly center: Point;
  readonly radius: number;
}

export interface Spot {
  readonly center: Point;
  readonly room: number;
}

export interface GroundSegment {
  readonly type: "bastion" | "wasteland";
  readonly index: number;
}

export interface Figure {
  // How far the figure reaches from its center at its full size.
  readonly reach: number;
  // The largest reach that fits around the point, in the same measure as `reach`.
  readonly roomAt: (point: Point) => number;
}

const SMALLEST_SCALE = 0.6;
const GRID_STEP = 2;

// A smaller difference between two spots comes only from rounding, so it counts as a tie.
const ROUNDING_ERROR = 1e-6;

function borderPoint(position: BorderPosition): Point {
  switch (position) {
    case "NW":
      return [25, 0];
    case "NE":
      return [75, 0];
    case "EN":
      return [100, 25];
    case "ES":
      return [100, 75];
    case "SE":
      return [75, 100];
    case "SW":
      return [25, 100];
    case "WS":
      return [0, 75];
    case "WN":
      return [0, 25];
  }
}

export function roomToTileEdges([x, y]: Point): number {
  return Math.min(x, y, TILE_SIZE - x, TILE_SIZE - y);
}

export function coverWalls({ walls }: TileLayout): Disc[] {
  return walls
    .flatMap(samplePoints)
    .map((center) => ({ center, radius: WALL_WIDTH / 2 }));
}

export function coverJunction({ hasJunction }: TileLayout): Disc[] {
  return hasJunction ? [{ center: TILE_CENTER, radius: JUNCTION_RADIUS }] : [];
}

export function coverWallsAndRoads(layout: TileLayout): Disc[] {
  return [
    ...coverWalls(layout),
    ...layout.roads
      .flatMap(({ centerLine }) => samplePoints(centerLine))
      .map((center) => ({ center, radius: ROAD_WIDTH / 2 })),
    ...coverJunction(layout),
  ];
}

function toGrid(value: number): number {
  const rounded = Math.round(value / GRID_STEP) * GRID_STEP;
  return Math.min(Math.max(rounded, GRID_STEP), TILE_SIZE - GRID_STEP);
}

function gridKey([x, y]: Point): number {
  return x * (TILE_SIZE + 1) + y;
}

function gridValuesWithin(middle: number, radius: number): number[] {
  const first = Math.ceil((middle - radius) / GRID_STEP);
  const last = Math.floor((middle + radius) / GRID_STEP);
  return Array.from(
    new Array<number>(Math.max(last - first + 1, 0)).keys(),
    (step) => (first + step) * GRID_STEP,
  );
}

function gridPointsOn({ center, radius }: Disc): Point[] {
  const yValues = gridValuesWithin(center[1], radius);
  return gridValuesWithin(center[0], radius)
    .flatMap((x) => yValues.map((y): Point => [x, y]))
    .filter((point) => distanceBetween(point, center) <= radius);
}

// Spreads out from the starts to every grid point it can reach without crossing a wall, a road or
// the tile's edge, so it stays in one segment.
function findSegmentPoints(
  starts: readonly Point[],
  wallsAndRoads: readonly Disc[],
): Point[] {
  const waiting = starts.map(([x, y]): Point => [toGrid(x), toGrid(y)]);
  // This goes through the walls and roads once, because checking each grid point against all of them
  // is slow.
  const seenOrCovered = new Set(
    wallsAndRoads.flatMap(gridPointsOn).map(gridKey),
  );
  const points: Point[] = [];
  for (let point = waiting.pop(); point; point = waiting.pop()) {
    const key = gridKey(point);
    if (seenOrCovered.has(key)) {
      continue;
    }
    seenOrCovered.add(key);
    if (roomToTileEdges(point) > 0) {
      points.push(point);
      const [x, y] = point;
      waiting.push(
        [x + GRID_STEP, y],
        [x - GRID_STEP, y],
        [x, y + GRID_STEP],
        [x, y - GRID_STEP],
      );
    }
  }
  return points;
}

// Positive when the point is clockwise of the line from the tile's center through the start, and
// negative when it's counterclockwise.
function clockwiseSide(start: Point, [x, y]: Point): number {
  const [centerX, centerY] = TILE_CENTER;
  return (
    (start[0] - centerX) * (y - centerY) - (start[1] - centerY) * (x - centerX)
  );
}

// In a long segment, many spots have the same room. The one nearest the tile's center is then in
// the middle of the segment. Ties left after that go by where each spot is from `start`,
// a point of the segment itself, so what stands there turns with its tile (FR-27).
function compareTiedSpots(one: Spot, other: Spot, start: Point): number {
  const differences = [
    distanceBetween(one.center, TILE_CENTER) -
      distanceBetween(other.center, TILE_CENTER),
    distanceBetween(one.center, start) - distanceBetween(other.center, start),
    clockwiseSide(start, other.center) - clockwiseSide(start, one.center),
  ];
  return (
    differences.find((difference) => Math.abs(difference) > ROUNDING_ERROR) ?? 0
  );
}

// Even the smallest figure stays inside the tile. Otherwise the tile's edge could cut it off, or it
// could reach onto the next tile.
export function pickRoomiestPoint(
  points: readonly Point[],
  start: Point,
  { reach, roomAt }: Figure,
): Spot | undefined {
  const spots = points
    .filter((point) => roomToTileEdges(point) >= SMALLEST_SCALE * reach)
    .map((center) => ({ center, room: roomAt(center) }));
  const mostRoom = spots.reduce(
    (most, { room }) => Math.max(most, room),
    -Infinity,
  );
  return spots
    .filter(({ room }) => mostRoom - room <= ROUNDING_ERROR)
    .toSorted((one, other) => compareTiedSpots(one, other, start))[0];
}

function pointsOnBorder({ type, index }: GroundSegment, tile: Tile): Point[] {
  switch (type) {
    case "bastion": {
      const edges = tile.bastionSegments[index]?.edges ?? [];
      return edges.map((edge) => EDGE_MIDDLES[edge]);
    }
    case "wasteland": {
      const positions = tile.wastelandSegments[index]?.borderPositions ?? [];
      return positions.map(borderPoint);
    }
  }
}

export function findRoomiestSpot(
  segment: GroundSegment,
  tile: Tile,
  layout: TileLayout,
  figure: Figure,
): Spot | undefined {
  const starts = pointsOnBorder(segment, tile);
  const [start = TILE_CENTER] = starts;
  const points = findSegmentPoints(starts, coverWallsAndRoads(layout));
  return pickRoomiestPoint(points, start, figure);
}

export function fitToSpot({ center, room }: Spot, reach: number): Placement {
  return {
    center,
    scale: Math.min(1, Math.max(SMALLEST_SCALE, room / reach)),
  };
}
