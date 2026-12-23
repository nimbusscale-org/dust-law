import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { countFeaturePoints, countOutpostPoints } from "./feature-points.js";
import { featureOf } from "./feature.js";
import type { LaidSegment } from "./feature.js";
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

function wasteland(x: number, y: number, index = 0): LaidSegment {
  return { space: { x, y }, type: "wasteland", index };
}

function pointsAt(board: Board, segment: LaidSegment): number {
  const feature = featureOf(board, segment);
  if (feature === undefined) {
    throw new Error(`No feature for ${JSON.stringify(segment)}.`);
  }
  return countFeaturePoints(board, feature);
}

// The three corners join the two bastion segments of twin-corner around its northeast.
const bastionWithTwoSegmentsOnOneTile: readonly LaidShape[] = [
  { shapeId: "corner", at: [0, -1], rotation: 90 },
  { shapeId: "corner", at: [1, -1], rotation: 180 },
  { shapeId: "corner", at: [1, 0], rotation: 270 },
  { shapeId: "twin-corner", at: [0, 0] },
];

describe("a bastion's points", () => {
  it("are 2 for each tile it spans", () => {
    const board = boardWith([
      { shapeId: "wall", at: [0, 0], rotation: 90 },
      { shapeId: "band", at: [1, 0], rotation: 90 },
      { shapeId: "wall", at: [2, 0], rotation: 270 },
    ]);

    // FR-61.
    expect(pointsAt(board, bastion(0, 0))).toBe(6);
    expect(pointsAt(board, bastion(1, 0))).toBe(6);
  });

  it("count a tile once when it holds two of the bastion's segments", () => {
    const board = boardWith(bastionWithTwoSegmentsOnOneTile);

    // FR-61, FR-62.
    expect(pointsAt(board, bastion(0, 0))).toBe(8);
  });
});

describe("a road's points", () => {
  it("are 1 for each tile it spans, without the outposts it ends at", () => {
    const board = boardWith([
      { shapeId: "outpost", at: [0, 0] },
      { shapeId: "road-straight", at: [1, 0], rotation: 90 },
      { shapeId: "road-straight", at: [2, 0], rotation: 90 },
      { shapeId: "road-straight", at: [3, 0], rotation: 90 },
      { shapeId: "outpost", at: [4, 0] },
    ]);

    // FR-61, FR-63.
    expect(pointsAt(board, road(1, 0))).toBe(3);
    expect(pointsAt(board, road(3, 0))).toBe(3);
  });

  it("count a tile once when it holds two of the road's segments", () => {
    const board = boardWith([
      { shapeId: "road-bend", at: [0, -1], rotation: 90 },
      { shapeId: "road-bend", at: [1, -1], rotation: 180 },
      { shapeId: "road-bend", at: [1, 0], rotation: 270 },
      { shapeId: "road-crossroads", at: [0, 0] },
    ]);

    // FR-61, FR-62.
    expect(pointsAt(board, road(0, 0, 0))).toBe(4);
  });
});

describe("an outpost's points", () => {
  it("are 9 when no surrounding tile has a bastion segment", () => {
    const board = boardWith([
      { shapeId: "outpost", at: [0, 0] },
      { shapeId: "open", at: [0, -1] },
      { shapeId: "road-straight", at: [1, 0], rotation: 90 },
      { shapeId: "open", at: [0, 1] },
      { shapeId: "open", at: [-1, 0] },
      { shapeId: "open", at: [1, -1] },
      { shapeId: "open", at: [1, 1] },
      { shapeId: "open", at: [-1, 1] },
      { shapeId: "open", at: [-1, -1] },
      // This bastion is outside the surrounding spaces.
      { shapeId: "wall", at: [0, -2] },
    ]);

    // FR-61.
    expect(countOutpostPoints(board, { x: 0, y: 0 })).toBe(9);
  });

  it("leave out each surrounding tile with a bastion segment, corners included", () => {
    const board = boardWith([
      { shapeId: "outpost", at: [0, 0] },
      { shapeId: "wall", at: [0, -1] },
      { shapeId: "road-straight", at: [1, 0], rotation: 90 },
      { shapeId: "open", at: [0, 1] },
      { shapeId: "open", at: [-1, 0] },
      { shapeId: "open", at: [1, -1] },
      { shapeId: "corner", at: [1, 1], rotation: 90 },
      // This tile has two bastion segments, and is still only one tile.
      { shapeId: "twin-corner", at: [-1, 1], rotation: 180 },
      { shapeId: "open", at: [-1, -1] },
    ]);

    // FR-61.
    expect(countOutpostPoints(board, { x: 0, y: 0 })).toBe(6);
  });

  it("are 1 when every surrounding tile has a bastion segment", () => {
    const board = boardWith([
      { shapeId: "outpost", at: [0, 0] },
      { shapeId: "wall", at: [0, -1] },
      { shapeId: "wall", at: [1, 0], rotation: 90 },
      { shapeId: "wall", at: [0, 1], rotation: 180 },
      { shapeId: "wall", at: [-1, 0], rotation: 270 },
      { shapeId: "wall", at: [1, -1] },
      { shapeId: "wall", at: [1, 1], rotation: 180 },
      { shapeId: "wall", at: [-1, 1], rotation: 180 },
      { shapeId: "wall", at: [-1, -1] },
    ]);

    // FR-61.
    expect(countOutpostPoints(board, { x: 0, y: 0 })).toBe(1);
  });
});

describe("a wasteland's points", () => {
  it("are 3 for a bastion it borders, only once the bastion is finished", () => {
    const unfinished = boardWith([
      { shapeId: "wall", at: [0, 0] },
      { shapeId: "open", at: [0, 1] },
    ]);
    const finished = layShapes(unfinished, [
      { shapeId: "wall", at: [0, -1], rotation: 180 },
    ]);

    // FR-61.
    expect(pointsAt(unfinished, wasteland(0, 1))).toBe(0);
    expect(pointsAt(finished, wasteland(0, 1))).toBe(3);
  });

  it("count only the finished one of two bastions on a tile", () => {
    const oneFinished = boardWith([
      { shapeId: "twin-walls", at: [0, 0] },
      { shapeId: "wall", at: [0, 1] },
    ]);
    const bothFinished = layShapes(oneFinished, [
      { shapeId: "wall", at: [0, -1], rotation: 180 },
    ]);

    // FR-61.
    expect(pointsAt(oneFinished, wasteland(0, 0))).toBe(3);
    expect(pointsAt(bothFinished, wasteland(0, 0))).toBe(6);
  });

  it("count each finished bastion when they're on different tiles", () => {
    // The bastion segments on the two walls at y 0 have the same ID.
    const board = boardWith([
      { shapeId: "wall", at: [0, 0] },
      { shapeId: "wall", at: [1, 0] },
      { shapeId: "wall", at: [0, -1], rotation: 180 },
      { shapeId: "wall", at: [1, -1], rotation: 180 },
    ]);

    // FR-61.
    expect(pointsAt(board, wasteland(0, 0))).toBe(6);
  });

  it("count a finished bastion once when they meet on several tiles", () => {
    const board = boardWith([
      { shapeId: "wall", at: [0, 0], rotation: 90 },
      { shapeId: "band", at: [1, 0], rotation: 90 },
      { shapeId: "wall", at: [2, 0], rotation: 270 },
      { shapeId: "open", at: [0, 1] },
      { shapeId: "open", at: [1, 1] },
      { shapeId: "open", at: [2, 1] },
    ]);

    // FR-61.
    expect(pointsAt(board, wasteland(1, 1))).toBe(3);
  });

  it("count a finished bastion once when they meet at two of its segments", () => {
    const board = boardWith(bastionWithTwoSegmentsOnOneTile);

    // FR-61.
    expect(pointsAt(board, wasteland(0, 0))).toBe(3);
  });

  it("leave out a finished bastion on the same tile that it doesn't border", () => {
    const board = boardWith([
      { shapeId: "wall-road", at: [0, 0] },
      { shapeId: "wall", at: [0, -1], rotation: 180 },
    ]);

    // FR-61.
    expect(pointsAt(board, wasteland(0, 0, 0))).toBe(3);
    expect(pointsAt(board, wasteland(0, 0, 1))).toBe(0);
  });

  it("count a finished bastion that also counts for another wasteland", () => {
    // The road to the gate keeps the wastelands on its two sides apart.
    const board = boardWith([
      { shapeId: "wall-gate", at: [0, 0] },
      { shapeId: "wall", at: [0, -1], rotation: 180 },
    ]);

    // FR-61, FR-90.
    expect(pointsAt(board, wasteland(0, 0, 0))).toBe(3);
    expect(pointsAt(board, wasteland(0, 0, 1))).toBe(3);
  });
});
