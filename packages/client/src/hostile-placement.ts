import type { HostileSegment, Tile } from "@dust-law/engine/src/tile.js";
import {
  coverWallsAndRoads,
  findRoomiestSpot,
  fitToSpot,
  roomToTileEdges,
  type Disc,
  type Placement,
  type Spot,
} from "./segment-spots.js";
import { pointAtShareOfLength, type Point } from "./tile-geometry.js";
import type { TileLayout } from "./tile-layout.js";
import { HOSTILE_LINE_WIDTH, HOSTILE_RADIUS } from "./tile-sizes.js";

// How far the diamond reaches from its center to its line's outer edge, along x plus along y.
const DIAMOND_REACH = HOSTILE_RADIUS + (HOSTILE_LINE_WIDTH / 2) * Math.SQRT2;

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

function findHostileSpot(
  { type, index }: HostileSegment,
  tile: Tile,
  layout: TileLayout,
): Spot | undefined {
  if (type === "road") {
    const road = layout.roads[index];
    if (road === undefined) {
      return undefined;
    }
    const center = pointAtShareOfLength(road.centerLine, 0.5);
    return { center, room: roomToTileEdges(center) };
  }
  const wallsAndRoads = coverWallsAndRoads(layout);
  return findRoomiestSpot({ type, index }, tile, layout, {
    reach: DIAMOND_REACH,
    roomAt: (point) =>
      wallsAndRoads.reduce(
        (room, disc) => Math.min(room, roomToDisc(point, disc)),
        roomToTileEdges(point),
      ),
  });
}

export function placeHostile(
  hostileSegment: HostileSegment,
  tile: Tile,
  layout: TileLayout,
): Placement {
  const spot = findHostileSpot(hostileSegment, tile, layout);
  if (spot === undefined) {
    const { type, index } = hostileSegment;
    throw new Error(`The tile has no ${type} segment ${String(index)}.`);
  }
  return fitToSpot(spot, DIAMOND_REACH);
}
