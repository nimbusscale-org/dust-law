import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board, Space } from "./board.js";
import { countTiles, featureOf } from "./feature.js";
import type { Feature, LaidSegment } from "./feature.js";
import { canLayTile } from "./placement.js";
import type { Rotation } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { HostileSegment, Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
  readonly rotation?: Rotation;
  readonly hostileSegment?: HostileSegment;
}

const CENTER: Space = { x: 0, y: 0 };

function tileOfShape(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function layShapes(board: Board, laidShapes: readonly LaidShape[]): Board {
  let grown = board;
  for (const { shapeId, at, rotation = 0, hostileSegment } of laidShapes) {
    const [x, y] = at;
    const shapeTile = tileOfShape(shapeId);
    const tile =
      hostileSegment === undefined
        ? shapeTile
        : { ...shapeTile, hostileSegment };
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

function existingFeature(board: Board, segment: LaidSegment): Feature {
  const feature = featureOf(board, segment);
  if (feature === undefined) {
    throw new Error(`No feature for ${JSON.stringify(segment)}.`);
  }
  return feature;
}

// Two tiles two spaces apart, with open tiles south of them that keep every tile adjacent to
// another. The space between the two, at 1, 0, is empty.
function boardWithGap(left: LaidShape, right: LaidShape): Board {
  return boardWith([
    left,
    { shapeId: "open", at: [0, 1] },
    { shapeId: "open", at: [1, 1] },
    { shapeId: "open", at: [2, 1] },
    right,
  ]);
}

describe("a feature's hostiles", () => {
  it.each<{ type: LaidSegment["type"]; shapeId: string }>([
    { type: "bastion", shapeId: "band" },
    { type: "road", shapeId: "road-straight" },
    { type: "wasteland", shapeId: "open" },
  ])("counts the hostiles on every tile of a $type", ({ type, shapeId }) => {
    const hostileSegment = { type, index: 0 };
    const none = boardWith([{ shapeId, at: [0, 0], rotation: 90 }]);
    const one = layShapes(none, [
      { shapeId, at: [1, 0], rotation: 90, hostileSegment },
    ]);
    const two = layShapes(one, [
      { shapeId, at: [-1, 0], rotation: 90, hostileSegment },
    ]);
    const segment: LaidSegment = { space: CENTER, type, index: 0 };

    // FR-31.
    expect(existingFeature(none, segment).hostileCount).toBe(0);
    expect(existingFeature(one, segment).hostileCount).toBe(1);
    expect(existingFeature(two, segment).hostileCount).toBe(2);
  });

  it("adds up the hostiles of two features that a tile joins into one", () => {
    const hostileSegment: HostileSegment = { type: "bastion", index: 0 };
    const before = boardWithGap(
      { shapeId: "wall", at: [0, 0], rotation: 90, hostileSegment },
      { shapeId: "wall", at: [2, 0], rotation: 270, hostileSegment },
    );
    const joined = layShapes(before, [
      { shapeId: "band", at: [1, 0], rotation: 90 },
    ]);

    // FR-31.
    expect(existingFeature(before, bastion(0, 0)).hostileCount).toBe(1);
    expect(existingFeature(joined, bastion(1, 0)).hostileCount).toBe(2);
  });

  it("counts a hostile only in the feature its own segment is part of", () => {
    const board = boardWith([
      {
        shapeId: "road-crossroads",
        at: [0, 0],
        hostileSegment: { type: "road", index: 2 },
      },
      { shapeId: "road-straight", at: [0, 1] },
      { shapeId: "road-straight", at: [0, -1] },
    ]);

    // FR-31.
    expect(existingFeature(board, road(0, 1)).hostileCount).toBe(1);
    expect(existingFeature(board, road(0, -1)).hostileCount).toBe(0);
    expect(existingFeature(board, wasteland(0, 0, 2)).hostileCount).toBe(0);
  });
});

describe("countTiles", () => {
  it("counts a tile once when a bastion has two segments on it", () => {
    // The three corners join the two bastion segments of twin-corner around its northeast.
    const board = boardWith([
      { shapeId: "corner", at: [0, -1], rotation: 90 },
      { shapeId: "corner", at: [1, -1], rotation: 180 },
      { shapeId: "corner", at: [1, 0], rotation: 270 },
      { shapeId: "twin-corner", at: [0, 0] },
    ]);

    // FR-62.
    expect(countTiles(existingFeature(board, bastion(0, 0)))).toBe(4);
  });

  it("counts a tile once when a road has two segments on it", () => {
    const board = boardWith([
      { shapeId: "road-bend", at: [0, -1], rotation: 90 },
      { shapeId: "road-bend", at: [1, -1], rotation: 180 },
      { shapeId: "road-bend", at: [1, 0], rotation: 270 },
      { shapeId: "road-crossroads", at: [0, 0] },
    ]);

    // FR-62.
    expect(countTiles(existingFeature(board, road(0, 0, 0)))).toBe(4);
    expect(countTiles(existingFeature(board, road(0, 0, 2)))).toBe(1);
  });

  it("leaves the outpost's tile out of a road that ends at it", () => {
    const roadLaidLast = boardWith([
      { shapeId: "outpost", at: [1, 0] },
      { shapeId: "road-straight", at: [2, 0], rotation: 90 },
      { shapeId: "road-straight", at: [3, 0], rotation: 90 },
      { shapeId: "road-straight", at: [0, 0], rotation: 90 },
    ]);
    const outpostLaidLast = layShapes(
      boardWithGap(
        { shapeId: "road-straight", at: [0, 0], rotation: 90 },
        { shapeId: "road-straight", at: [2, 0], rotation: 90 },
      ),
      [
        { shapeId: "road-straight", at: [3, 0], rotation: 90 },
        { shapeId: "outpost", at: [1, 0] },
      ],
    );

    for (const board of [roadLaidLast, outpostLaidLast]) {
      // FR-63.
      expect(countTiles(existingFeature(board, road(0, 0)))).toBe(1);
      expect(countTiles(existingFeature(board, road(2, 0)))).toBe(2);
    }
  });
});
