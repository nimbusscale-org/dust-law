import type {
  BorderPosition,
  HostileSegment,
  Tile,
} from "@dust-law/engine/src/tile.js";
import {
  distanceBetween,
  pointAtShareOfLength,
  samplePoints,
  TILE_CENTER,
  TILE_SIZE,
  type Point,
} from "./tile-geometry.js";
import { EDGE_MIDDLES, type TileLayout } from "./tile-layout.js";
import {
  HOSTILE_LINE_WIDTH,
  HOSTILE_RADIUS,
  JUNCTION_RADIUS,
  ROAD_WIDTH,
  WALL_WIDTH,
} from "./tile-sizes.js";

export interface HostilePlacement {
  readonly center: Point;
  readonly scale: number;
}

interface Disc {
  readonly center: Point;
  readonly radius: number;
}

interface Spot {
  readonly center: Point;
  readonly room: number;
}

const SMALLEST_SCALE = 0.6;
const GRID_STEP = 2;

// How far the diamond reaches from its center to its line's outer edge, along x plus along y.
const DIAMOND_REACH = HOSTILE_RADIUS + (HOSTILE_LINE_WIDTH / 2) * Math.SQRT2;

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

const SMALLEST_DIAMOND_REACH = SMALLEST_SCALE * DIAMOND_REACH;

function roomToTileEdges([x, y]: Point): number {
  return Math.min(x, y, TILE_SIZE - x, TILE_SIZE - y);
}

// The reach of the largest diamond around the point that stays off the disc. It's zero or less when
// the disc covers the point.
function roomToDisc(point: Point, { center, radius }: Disc): number {
  const alongX = Math.abs(point[0] - center[0]);
  const alongY = Math.abs(point[1] - center[1]);
  const shorter = Math.min(alongX, alongY);
  const longer = Math.max(alongX, alongY);
  const diagonalReach = radius * Math.SQRT1_2;
  return shorter >= diagonalReach
    ? shorter + longer - 2 * diagonalReach
    : longer - Math.sqrt(radius ** 2 - shorter ** 2);
}

function coverWallsAndRoads({ walls, roads, hasJunction }: TileLayout): Disc[] {
  return [
    ...walls
      .flatMap(samplePoints)
      .map((center) => ({ center, radius: WALL_WIDTH / 2 })),
    ...roads
      .flatMap(({ centerLine }) => samplePoints(centerLine))
      .map((center) => ({ center, radius: ROAD_WIDTH / 2 })),
    ...(hasJunction ? [{ center: TILE_CENTER, radius: JUNCTION_RADIUS }] : []),
  ];
}

function roomAt(point: Point, obstacles: readonly Disc[]): number {
  return obstacles.reduce(
    (room, disc) => Math.min(room, roomToDisc(point, disc)),
    roomToTileEdges(point),
  );
}

function toGrid(value: number): number {
  const rounded = Math.round(value / GRID_STEP) * GRID_STEP;
  return Math.min(Math.max(rounded, GRID_STEP), TILE_SIZE - GRID_STEP);
}

// Spreads out from the starts to every grid point it can reach without crossing a wall, a road or
// the tile's edge, so it stays in one segment.
function findSpots(
  starts: readonly Point[],
  obstacles: readonly Disc[],
): Spot[] {
  const waiting = starts.map(([x, y]): Point => [toGrid(x), toGrid(y)]);
  const seen = new Set<string>();
  const spots: Spot[] = [];
  for (let point = waiting.pop(); point; point = waiting.pop()) {
    const key = point.join(" ");
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const room = roomAt(point, obstacles);
    if (room > 0) {
      spots.push({ center: point, room });
      const [x, y] = point;
      waiting.push(
        [x + GRID_STEP, y],
        [x - GRID_STEP, y],
        [x, y + GRID_STEP],
        [x, y - GRID_STEP],
      );
    }
  }
  return spots;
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
// a point of the segment itself, so the hostile turns with its tile (FR-27).
function compareSpots(one: Spot, other: Spot, start: Point): number {
  const roomDifference = other.room - one.room;
  if (Math.abs(roomDifference) > 1e-6) {
    return roomDifference;
  }
  return (
    distanceBetween(one.center, TILE_CENTER) -
      distanceBetween(other.center, TILE_CENTER) ||
    distanceBetween(one.center, start) - distanceBetween(other.center, start) ||
    clockwiseSide(start, other.center) - clockwiseSide(start, one.center)
  );
}

// Even the smallest diamond stays inside the tile, so the tile's edge doesn't cut it off.
function pickRoomiestSpot(
  starts: readonly Point[],
  layout: TileLayout,
): Spot | undefined {
  const [start = TILE_CENTER] = starts;
  return findSpots(starts, coverWallsAndRoads(layout))
    .filter(({ center }) => roomToTileEdges(center) >= SMALLEST_DIAMOND_REACH)
    .toSorted((one, other) => compareSpots(one, other, start))[0];
}

function findRoomiestSpot(
  { type, index }: HostileSegment,
  tile: Tile,
  layout: TileLayout,
): Spot | undefined {
  switch (type) {
    case "road": {
      const road = layout.roads[index];
      if (road === undefined) {
        return undefined;
      }
      const center = pointAtShareOfLength(road.centerLine, 0.5);
      return { center, room: roomToTileEdges(center) };
    }
    case "bastion": {
      const edges = tile.bastionSegments[index]?.edges ?? [];
      const starts = edges.map((edge) => EDGE_MIDDLES[edge]);
      return pickRoomiestSpot(starts, layout);
    }
    case "wasteland": {
      const positions = tile.wastelandSegments[index]?.borderPositions ?? [];
      const starts = positions.map(borderPoint);
      return pickRoomiestSpot(starts, layout);
    }
  }
}

export function placeHostile(
  hostileSegment: HostileSegment,
  tile: Tile,
  layout: TileLayout,
): HostilePlacement {
  const spot = findRoomiestSpot(hostileSegment, tile, layout);
  if (spot === undefined) {
    const { type, index } = hostileSegment;
    throw new Error(`The tile has no ${type} segment ${String(index)}.`);
  }
  return {
    center: spot.center,
    scale: Math.min(1, Math.max(SMALLEST_SCALE, spot.room / DIAMOND_REACH)),
  };
}
