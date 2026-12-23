import type { EnforcerSegment } from "@dust-law/engine/src/game-state.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { ENFORCER_REACH } from "./enforcer-figure.js";
import { placeHostile } from "./hostile-placement.js";
import {
  coverJunction,
  coverWalls,
  coverWallsAndRoads,
  findRoomiestSpot,
  fitToSpot,
  pickRoomiestPoint,
  roomToTileEdges,
  type Disc,
  type Figure,
  type Placement,
  type Spot,
} from "./segment-spots.js";
import {
  distanceBetween,
  samplePoints,
  TILE_CENTER,
  type Point,
} from "./tile-geometry.js";
import { layOutTile, type TileLayout } from "./tile-layout.js";
import { HOSTILE_LINE_WIDTH, HOSTILE_RADIUS } from "./tile-sizes.js";

function coverHostile(tile: Tile, layout: TileLayout): Disc[] {
  const { hostileSegment } = tile;
  if (hostileSegment === undefined) {
    return [];
  }
  const { center, scale } = placeHostile(hostileSegment, tile, layout);
  const radius = scale * (HOSTILE_RADIUS + HOSTILE_LINE_WIDTH / 2);
  return [{ center, radius }];
}

function enforcerAmong(obstacles: readonly Disc[]): Figure {
  const roomAt = (point: Point): number =>
    obstacles.reduce(
      (room, { center, radius }) =>
        Math.min(room, distanceBetween(point, center) - radius),
      roomToTileEdges(point),
    );
  return { reach: ENFORCER_REACH, roomAt };
}

function findEnforcerSpot(
  { type, index }: EnforcerSegment,
  tile: Tile,
): Spot | undefined {
  if (type === "outpost") {
    return tile.hasOutpost
      ? { center: TILE_CENTER, room: ENFORCER_REACH }
      : undefined;
  }
  const layout = layOutTile(tile);
  const hostile = coverHostile(tile, layout);
  if (type === "road") {
    const road = layout.roads[index];
    const obstacles = [
      ...coverWalls(layout),
      ...coverJunction(layout),
      ...hostile,
    ];
    return (
      road &&
      pickRoomiestPoint(
        samplePoints(road.centerLine),
        road.centerLine[0],
        enforcerAmong(obstacles),
      )
    );
  }
  const obstacles = [...coverWallsAndRoads(layout), ...hostile];
  return findRoomiestSpot(
    { type, index },
    tile,
    layout,
    enforcerAmong(obstacles),
  );
}

export function placeEnforcer(segment: EnforcerSegment, tile: Tile): Placement {
  const spot = findEnforcerSpot(segment, tile);
  if (spot === undefined) {
    const { type, index } = segment;
    throw new Error(`The tile has no ${type} segment ${String(index)}.`);
  }
  return fitToSpot(spot, ENFORCER_REACH);
}
