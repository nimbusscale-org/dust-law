import { describe, expect, it } from "vitest";
import { emptyBoard, layTile, tileAt } from "./board.js";
import { canLayTile } from "./placement.js";
import { rotateTile } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { Tile } from "./tile.js";

function tileOfShape(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

describe("the board", () => {
  it("records each tile in its space, as it was rotated when it was laid", () => {
    const wall = tileOfShape("wall");
    const open = tileOfShape("open");
    const first = layTile(emptyBoard, { x: 0, y: 0 }, open, 0);
    const board = layTile(first, { x: 1, y: 0 }, wall, 90);

    // FR-44: the board holds each laid tile in its space, and every other space is empty.
    expect(tileAt(board, { x: 0, y: 0 })).toEqual(open);
    expect(tileAt(board, { x: 1, y: 0 })).toEqual(rotateTile(wall, 90));
    expect(tileAt(board, { x: 0, y: 1 })).toBeUndefined();
    // FR-44: laying a tile returns a grown board, and leaves the given one as it was.
    expect(tileAt(first, { x: 1, y: 0 })).toBeUndefined();
    expect(tileAt(emptyBoard, { x: 0, y: 0 })).toBeUndefined();
  });

  it.each([
    { direction: "north", step: { x: 0, y: -1 } },
    { direction: "east", step: { x: 1, y: 0 } },
    { direction: "south", step: { x: 0, y: 1 } },
    { direction: "west", step: { x: -1, y: 0 } },
  ])("grows $direction from its first tile", ({ step }) => {
    const open = tileOfShape("open");
    let board = layTile(emptyBoard, { x: 0, y: 0 }, open, 0);

    for (let distance = 1; distance <= 200; distance += 1) {
      const space = { x: step.x * distance, y: step.y * distance };
      // FR-44.
      expect(canLayTile(board, space, open, 0)).toBe(true);
      board = layTile(board, space, open, 0);
      expect(tileAt(board, space)).toEqual(open);
    }
  });
});
