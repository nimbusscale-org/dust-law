import {
  adjacentSpaces,
  spaceKey,
  surroundingSpaces,
  tileAt,
} from "./board.js";
import type { Board, Space } from "./board.js";
import { rotateTile } from "./rotation.js";
import type { Rotation } from "./rotation.js";
import type { Edge, EdgeType, Tile } from "./tile.js";

export interface Placement {
  readonly space: Space;
  readonly rotation: Rotation;
}

export const ROTATIONS: readonly Rotation[] = [0, 90, 180, 270];

export const OPPOSITE_EDGE: Readonly<Record<Edge, Edge>> = {
  north: "south",
  east: "west",
  south: "north",
  west: "east",
};

// Meets FR-42.
const CAN_TOUCH: Readonly<Record<EdgeType, ReadonlySet<EdgeType>>> = {
  bastion: new Set(["bastion"]),
  road: new Set(["road", "outpost"]),
  wasteland: new Set(["wasteland", "outpost"]),
  outpost: new Set(["road", "wasteland"]),
};

// The tile is given before it's turned by the rotation.
export function canLayTile(
  board: Board,
  space: Space,
  tile: Tile,
  rotation: Rotation,
): boolean {
  // FR-41.
  if (tileAt(board, space) !== undefined) {
    return false;
  }
  const turned = rotateTile(tile, rotation);
  let hasAdjacentTile = false;
  for (const { space: adjacent, edge } of adjacentSpaces(space)) {
    const adjacentTile = tileAt(board, adjacent);
    if (adjacentTile === undefined) {
      continue;
    }
    hasAdjacentTile = true;
    // FR-42.
    const touching = adjacentTile.edges[OPPOSITE_EDGE[edge]];
    if (!CAN_TOUCH[turned.edges[edge]].has(touching)) {
      return false;
    }
  }
  // FR-41.
  if (!hasAdjacentTile) {
    return false;
  }
  // FR-43.
  return !(
    turned.hasOutpost &&
    surroundingSpaces(space).some(
      (surrounding) => tileAt(board, surrounding)?.hasOutpost === true,
    )
  );
}

// The empty spaces that can pass FR-41.
export function findSpacesBesideTiles(board: Board): readonly Space[] {
  const emptySpaces = new Map<string, Space>();
  for (const { space: laidSpace } of board.laidTiles.values()) {
    for (const { space } of adjacentSpaces(laidSpace)) {
      if (tileAt(board, space) === undefined) {
        emptySpaces.set(spaceKey(space), space);
      }
    }
  }
  return [...emptySpaces.values()];
}

// Each space and rotation goes through canLayTile, so the rules are written once. This fit check
// ignores hostiles, since no rule in F-SEC-6 looks at them.
export function findPlacements(board: Board, tile: Tile): readonly Placement[] {
  const placements: Placement[] = [];
  for (const space of findSpacesBesideTiles(board)) {
    for (const rotation of ROTATIONS) {
      if (canLayTile(board, space, tile, rotation)) {
        placements.push({ space, rotation });
      }
    }
  }
  return placements;
}
