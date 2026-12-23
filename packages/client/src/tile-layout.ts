import type { Edge, RoadSegment, Tile } from "@dust-law/engine/src/tile.js";
import {
  outlineBastionSegment,
  type BastionOutline,
} from "./bastion-outline.js";
import {
  angleDegreesAtTime,
  distanceBetween,
  pointAtTime,
  quadraticCurve,
  straightCurve,
  TILE_CENTER,
  type Curve,
  type Point,
} from "./tile-geometry.js";

export interface Gate {
  readonly position: Point;
  readonly wallAngleDegrees: number;
}

export interface RoadLayout {
  readonly centerLine: Curve;
  readonly gate?: Gate;
}

export interface TileLayout {
  readonly bastions: readonly BastionOutline[];
  readonly walls: readonly Curve[];
  readonly roads: readonly RoadLayout[];
  readonly hasJunction: boolean;
}

export const EDGE_MIDDLES: Readonly<Record<Edge, Point>> = {
  north: [50, 0],
  east: [100, 50],
  south: [50, 100],
  west: [0, 50],
};

const BISECTION_STEPS = 30;

// Finds where a wall crosses the straight line from `start` through the tile's center.
function findGate(wall: Curve, start: Point): Gate | undefined {
  const [startX, startY] = start;
  const [centerX, centerY] = TILE_CENTER;
  // Positive on one side of the line and negative on the other.
  const sideAt = (time: number): number => {
    const [x, y] = pointAtTime(wall, time);
    return (
      (centerX - startX) * (y - startY) - (centerY - startY) * (x - startX)
    );
  };
  const firstSide = Math.sign(sideAt(0));
  if (firstSide === Math.sign(sideAt(1))) {
    return undefined;
  }
  let before = 0;
  let after = 1;
  for (let step = 0; step < BISECTION_STEPS; step += 1) {
    const middle = (before + after) / 2;
    if (Math.sign(sideAt(middle)) === firstSide) {
      before = middle;
    } else {
      after = middle;
    }
  }
  return {
    position: pointAtTime(wall, after),
    wallAngleDegrees: angleDegreesAtTime(wall, after),
  };
}

function layOutRoadToGate(start: Point, walls: readonly Curve[]): RoadLayout {
  const [gate] = walls
    .flatMap((wall) => findGate(wall, start) ?? [])
    .toSorted(
      (one, other) =>
        distanceBetween(one.position, start) -
        distanceBetween(other.position, start),
    );
  if (gate === undefined) {
    throw new Error("A road segment ends at a gate, but meets no wall.");
  }
  return { centerLine: straightCurve(start, gate.position), gate };
}

function layOutRoad(
  { edges, endsAt }: RoadSegment,
  tile: Tile,
  bastions: readonly BastionOutline[],
): RoadLayout {
  const [start = TILE_CENTER, end = TILE_CENTER] = edges.map(
    (edge) => EDGE_MIDDLES[edge],
  );
  if (endsAt?.type === "gate") {
    const walls = bastions.flatMap((outline, index) =>
      tile.bastionSegments[index]?.id === endsAt.bastionSegmentId
        ? outline.walls
        : [],
    );
    return layOutRoadToGate(start, walls);
  }
  // Between two opposite edges, and to a junction, the control point is on the straight line.
  return { centerLine: quadraticCurve(start, TILE_CENTER, end) };
}

export function layOutTile(tile: Tile): TileLayout {
  const bastions = tile.bastionSegments.map((segment) =>
    outlineBastionSegment(segment, tile),
  );
  return {
    bastions,
    walls: bastions.flatMap(({ walls }) => walls),
    roads: tile.roadSegments.map((segment) =>
      layOutRoad(segment, tile, bastions),
    ),
    hasJunction: tile.roadSegments.some(
      ({ endsAt }) => endsAt?.type === "junction",
    ),
  };
}
