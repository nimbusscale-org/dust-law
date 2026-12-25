import { rotateTile } from "./rotation.js";
import type { Rotation } from "./rotation.js";
import type { Edge, Tile } from "./tile.js";

// x goes up toward the east, and y goes up toward the south.
export interface Space {
  readonly x: number;
  readonly y: number;
}

export interface LaidTile {
  readonly space: Space;
  // As it was rotated when it was laid.
  readonly tile: Tile;
}

// A map keyed by space, not a fixed-size grid, so the board has no boundary (FR-44).
export interface Board {
  readonly laidTiles: ReadonlyMap<string, LaidTile>;
}

export interface AdjacentSpace {
  readonly space: Space;
  // The edge of the given space that this space shares.
  readonly edge: Edge;
}

export const emptyBoard: Board = { laidTiles: new Map() };

export function spaceKey({ x, y }: Space): string {
  return `${String(x)},${String(y)}`;
}

// Doesn't check FR-41, FR-42 or FR-43, so it can lay a board's first tile.
export function layTile(
  board: Board,
  space: Space,
  tile: Tile,
  rotation: Rotation,
): Board {
  const laidTiles = new Map(board.laidTiles);
  laidTiles.set(spaceKey(space), {
    space: { x: space.x, y: space.y },
    tile: rotateTile(tile, rotation),
  });
  return { laidTiles };
}

export function boardFromLaidTiles(laidTiles: readonly LaidTile[]): Board {
  return {
    laidTiles: new Map(
      laidTiles.map((laidTile) => [spaceKey(laidTile.space), laidTile]),
    ),
  };
}

export function tileAt(board: Board, space: Space): Tile | undefined {
  return board.laidTiles.get(spaceKey(space))?.tile;
}

export function adjacentSpaces({ x, y }: Space): readonly AdjacentSpace[] {
  return [
    { space: { x, y: y - 1 }, edge: "north" },
    { space: { x: x + 1, y }, edge: "east" },
    { space: { x, y: y + 1 }, edge: "south" },
    { space: { x: x - 1, y }, edge: "west" },
  ];
}

export function surroundingSpaces({ x, y }: Space): readonly Space[] {
  const spaces: Space[] = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx !== 0 || dy !== 0) {
        spaces.push({ x: x + dx, y: y + dy });
      }
    }
  }
  return spaces;
}
