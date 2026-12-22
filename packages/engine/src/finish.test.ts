import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { featureOf } from "./feature.js";
import type { LaidSegment } from "./feature.js";
import { isFeatureFinished, isOutpostFinished } from "./finish.js";
import { canLayTile } from "./placement.js";
import type { Rotation } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
  readonly rotation?: Rotation;
}

function tileOfShape(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function layShapes(board: Board, laidShapes: readonly LaidShape[]): Board {
  let grown = board;
  for (const { shapeId, at, rotation = 0 } of laidShapes) {
    const [x, y] = at;
    const tile = tileOfShape(shapeId);
    if (grown !== emptyBoard && !canLayTile(grown, { x, y }, tile, rotation)) {
      throw new Error(
        `${shapeId} can't be laid at ${String(x)}, ${String(y)}.`,
      );
    }
    grown = layTile(grown, { x, y }, tile, rotation);
  }
  return grown;
}

function boardWith(laidShapes: readonly LaidShape[]): Board {
  return layShapes(emptyBoard, laidShapes);
}

function bastion(x: number, y: number, index = 0): LaidSegment {
  return { space: { x, y }, type: "bastion", index };
}

function road(x: number, y: number, index = 0): LaidSegment {
  return { space: { x, y }, type: "road", index };
}

function isFinishedAt(board: Board, segment: LaidSegment): boolean {
  const feature = featureOf(board, segment);
  if (feature === undefined) {
    throw new Error(`No feature for ${JSON.stringify(segment)}.`);
  }
  return isFeatureFinished(board, feature);
}

describe("a finished bastion", () => {
  it("is finished once its last open edge is covered, however many tiles away", () => {
    const open = boardWith([
      { shapeId: "wall", at: [0, 0], rotation: 90 },
      { shapeId: "band", at: [1, 0], rotation: 90 },
      { shapeId: "band", at: [2, 0], rotation: 90 },
    ]);
    const closed = layShapes(open, [
      { shapeId: "wall", at: [3, 0], rotation: 270 },
    ]);

    // FR-56.
    expect(isFinishedAt(open, bastion(0, 0))).toBe(false);
    expect(isFinishedAt(closed, bastion(0, 0))).toBe(true);
    expect(isFinishedAt(closed, bastion(3, 0))).toBe(true);
  });

  const wallsAroundFull: readonly (LaidShape & { side: string })[] = [
    { side: "north", shapeId: "wall", at: [0, -1], rotation: 180 },
    { side: "east", shapeId: "wall", at: [1, 0], rotation: 270 },
    { side: "south", shapeId: "wall", at: [0, 1], rotation: 0 },
    { side: "west", shapeId: "wall", at: [-1, 0], rotation: 90 },
  ];

  it.each(wallsAroundFull)(
    "needs the $side space next to a tile that's all bastion",
    (last) => {
      const open = boardWith([
        { shapeId: "full", at: [0, 0] },
        ...wallsAroundFull.filter((wall) => wall !== last),
      ]);
      const closed = layShapes(open, [last]);

      // FR-56.
      expect(isFinishedAt(open, bastion(0, 0))).toBe(false);
      expect(isFinishedAt(closed, bastion(0, 0))).toBe(true);
    },
  );

  it("is told apart from another bastion on the same tile", () => {
    const board = boardWith([
      { shapeId: "twin-walls", at: [0, 0] },
      { shapeId: "wall", at: [0, -1], rotation: 180 },
    ]);

    // FR-56.
    expect(isFinishedAt(board, bastion(0, 0, 0))).toBe(true);
    expect(isFinishedAt(board, bastion(0, 0, 1))).toBe(false);
  });
});

describe("a finished road", () => {
  // Each road runs east from 0, 0 to its last tile, except the loop.
  it.each<{ end: string; before: readonly LaidShape[]; last: LaidShape }>([
    {
      end: "ends at a junction",
      before: [
        { shapeId: "road-junction", at: [0, 0] },
        { shapeId: "road-straight", at: [1, 0], rotation: 90 },
      ],
      last: { shapeId: "road-crossroads", at: [2, 0] },
    },
    {
      end: "ends at a gate",
      before: [
        { shapeId: "wall-gate", at: [0, 0], rotation: 270 },
        { shapeId: "road-straight", at: [1, 0], rotation: 90 },
      ],
      last: { shapeId: "wall-gate", at: [2, 0], rotation: 90 },
    },
    {
      end: "ends at an outpost",
      before: [
        { shapeId: "outpost", at: [0, 0] },
        { shapeId: "road-straight", at: [1, 0], rotation: 90 },
      ],
      last: { shapeId: "outpost", at: [2, 0] },
    },
    {
      end: "is a loop with no end",
      before: [
        { shapeId: "road-bend", at: [0, 0], rotation: 90 },
        { shapeId: "road-bend", at: [1, 0], rotation: 180 },
        { shapeId: "road-bend", at: [1, 1], rotation: 270 },
      ],
      last: { shapeId: "road-bend", at: [0, 1], rotation: 0 },
    },
  ])(
    "is finished when it $end, once its last tile is laid",
    ({ before, last }) => {
      const open = boardWith(before);
      const closed = layShapes(open, [last]);

      // FR-57.
      expect(isFinishedAt(open, road(1, 0))).toBe(false);
      expect(isFinishedAt(closed, road(1, 0))).toBe(true);
    },
  );

  it("is told apart from the other roads at the same junction", () => {
    const board = boardWith([
      { shapeId: "road-crossroads", at: [0, 0] },
      { shapeId: "road-crossroads", at: [1, 0] },
    ]);

    // FR-57.
    expect(isFinishedAt(board, road(0, 0, 1))).toBe(true);
    for (const index of [0, 2, 3]) {
      expect(isFinishedAt(board, road(0, 0, index))).toBe(false);
    }
  });
});

describe("a finished outpost", () => {
  // The four adjacent spaces come first, so each corner is next to a laid tile when its turn comes.
  const surrounding: readonly LaidShape[] = [
    { shapeId: "open", at: [0, -1] },
    { shapeId: "open", at: [1, 0] },
    { shapeId: "open", at: [0, 1] },
    { shapeId: "open", at: [-1, 0] },
    { shapeId: "open", at: [1, -1] },
    { shapeId: "open", at: [1, 1] },
    { shapeId: "open", at: [-1, 1] },
    { shapeId: "open", at: [-1, -1] },
  ];

  it.each(surrounding)("needs a tile in the space at $at", (last) => {
    const open = boardWith([
      { shapeId: "outpost", at: [0, 0] },
      ...surrounding.filter((laid) => laid !== last),
    ]);
    const closed = layShapes(open, [last]);

    // FR-58.
    expect(isOutpostFinished(open, { x: 0, y: 0 })).toBe(false);
    expect(isOutpostFinished(closed, { x: 0, y: 0 })).toBe(true);
  });
});
