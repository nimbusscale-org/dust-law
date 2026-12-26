import { expect, it } from "vitest";
import { emptyBoard, layTile, spaceKey } from "./board.js";
import type { Board, Space } from "./board.js";
import { findDeadZones } from "./dead-zones.js";
import type { Rotation } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";

interface LaidShape {
  readonly shapeId: string;
  readonly space: Space;
  readonly rotation?: Rotation;
}

function boardWith(laidShapes: readonly LaidShape[]): Board {
  let board = emptyBoard;
  for (const { shapeId, space, rotation = 0 } of laidShapes) {
    const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
    if (shape === undefined) {
      throw new Error(`The shape catalog has no shape ${shapeId}.`);
    }
    board = layTile(board, space, shape.tile, rotation);
  }
  return board;
}

function deadZonesOf(laidShapes: readonly LaidShape[]): string[] {
  return findDeadZones(boardWith(laidShapes)).map(spaceKey).toSorted();
}

// The space at x, y needs a bastion to the north, a wasteland to the east and a road to the west. No
// shape has those three edges in that sequence, whatever its south edge is.
function impossibleEdgesAround({ x, y }: Space): LaidShape[] {
  return [
    { shapeId: "wall", space: { x, y: y - 1 }, rotation: 180 },
    { shapeId: "open", space: { x: x + 1, y } },
    { shapeId: "road-straight", space: { x: x - 1, y }, rotation: 90 },
  ];
}

// The space at 2,-1 needs a road to the north and a wasteland on each other side. Only the outpost
// shape fits there.
const ONLY_AN_OUTPOST_FITS: readonly LaidShape[] = [
  { shapeId: "road-straight", space: { x: 2, y: -2 } },
  { shapeId: "open", space: { x: 3, y: -1 } },
  { shapeId: "open", space: { x: 2, y: 0 } },
  { shapeId: "open", space: { x: 1, y: -1 } },
];

it("a space whose adjacent edges no shape matches is a dead zone", () => {
  // FR-123-1.
  expect(deadZonesOf(impossibleEdgesAround({ x: 2, y: -1 }))).toEqual(["2,-1"]);
});

it("a space that a shape fits in only one rotation isn't a dead zone", () => {
  // FR-123-1: the wall-bend shape fits at 2,-1, with its bastion to the north, its road to the east
  // and its wasteland to the west.
  expect(
    deadZonesOf([
      { shapeId: "wall", space: { x: 2, y: -2 }, rotation: 180 },
      { shapeId: "road-straight", space: { x: 3, y: -1 }, rotation: 90 },
      { shapeId: "open", space: { x: 1, y: -1 } },
    ]),
  ).toEqual([]);
});

it("an outpost that touches a space only at a corner can make it a dead zone", () => {
  // FR-123-1.
  expect(deadZonesOf(ONLY_AN_OUTPOST_FITS)).toEqual([]);
  expect(
    deadZonesOf([
      ...ONLY_AN_OUTPOST_FITS,
      { shapeId: "outpost", space: { x: 3, y: 0 } },
    ]),
  ).toEqual(["2,-1"]);
});

it("an empty space with no adjacent tile isn't a dead zone", () => {
  // FR-123-1.
  expect(deadZonesOf([{ shapeId: "open", space: { x: 0, y: 0 } }])).toEqual([]);
});

it("each of a board's dead zones is given once", () => {
  // FR-123-1.
  expect(
    deadZonesOf([
      ...impossibleEdgesAround({ x: -7, y: 4 }),
      ...impossibleEdgesAround({ x: 2, y: -1 }),
    ]),
  ).toEqual(["-7,4", "2,-1"]);
});
