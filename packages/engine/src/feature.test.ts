import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { featureOf } from "./feature.js";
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

// Looks the feature up from each of its segments. The order of a feature's segments isn't part of
// the result.
function expectOneFeature(
  board: Board,
  segments: readonly LaidSegment[],
): void {
  for (const segment of segments) {
    const feature = existingFeature(board, segment);
    expect(feature.type).toBe(segment.type);
    expect(feature.segments).toHaveLength(segments.length);
    expect(feature.segments).toEqual(expect.arrayContaining([...segments]));
  }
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

describe("joining bastion segments and road segments", () => {
  // Unrotated, twin-walls has b0 on the north and b1 on the south. Turned 90°, b0 is on the east
  // and b1 on the west.
  it.each<{
    x: number;
    y: number;
    rotation: Rotation;
    centerIndex: number;
    laidIndex: number;
  }>([
    { x: 0, y: -1, rotation: 0, centerIndex: 0, laidIndex: 1 },
    { x: 1, y: 0, rotation: 90, centerIndex: 0, laidIndex: 1 },
    { x: 0, y: 1, rotation: 0, centerIndex: 1, laidIndex: 0 },
    { x: -1, y: 0, rotation: 90, centerIndex: 1, laidIndex: 0 },
  ])(
    "joins only the two bastion segments on the shared edge, for a tile laid at $x, $y",
    ({ x, y, rotation, centerIndex, laidIndex }) => {
      const board = boardWith([
        { shapeId: "twin-walls", at: [0, 0], rotation },
        { shapeId: "twin-walls", at: [x, y], rotation },
      ]);

      // FR-28.
      expectOneFeature(board, [
        bastion(0, 0, centerIndex),
        bastion(x, y, laidIndex),
      ]);
      expectOneFeature(board, [bastion(0, 0, 1 - centerIndex)]);
      expectOneFeature(board, [bastion(x, y, 1 - laidIndex)]);
    },
  );

  // The road segments of road-crossroads are on the north, east, south and west, in that order.
  it.each([
    { x: 0, y: -1, centerIndex: 0, laidIndex: 2 },
    { x: 1, y: 0, centerIndex: 1, laidIndex: 3 },
    { x: 0, y: 1, centerIndex: 2, laidIndex: 0 },
    { x: -1, y: 0, centerIndex: 3, laidIndex: 1 },
  ])(
    "joins only the two road segments on the shared edge, for a tile laid at $x, $y",
    ({ x, y, centerIndex, laidIndex }) => {
      const board = boardWith([
        { shapeId: "road-crossroads", at: [0, 0] },
        { shapeId: "road-crossroads", at: [x, y] },
      ]);

      // FR-28.
      expectOneFeature(board, [road(0, 0, centerIndex), road(x, y, laidIndex)]);
      for (const index of [0, 1, 2, 3]) {
        if (index !== centerIndex) {
          expectOneFeature(board, [road(0, 0, index)]);
        }
        if (index !== laidIndex) {
          expectOneFeature(board, [road(x, y, index)]);
        }
      }
    },
  );

  it("joins two bastions on the board into one when the laid tile's segment meets both", () => {
    const before = boardWithGap(
      { shapeId: "wall", at: [0, 0], rotation: 90 },
      { shapeId: "wall", at: [2, 0], rotation: 270 },
    );
    const joined = layShapes(before, [
      { shapeId: "band", at: [1, 0], rotation: 90 },
    ]);
    const apart = layShapes(before, [
      { shapeId: "twin-walls", at: [1, 0], rotation: 90 },
    ]);

    // FR-28.
    expectOneFeature(joined, [bastion(0, 0), bastion(1, 0), bastion(2, 0)]);
    expectOneFeature(apart, [bastion(0, 0), bastion(1, 0, 1)]);
    expectOneFeature(apart, [bastion(2, 0), bastion(1, 0, 0)]);
    // FR-28: laying a tile leaves the features of the given board as they were.
    expectOneFeature(before, [bastion(0, 0)]);
    expectOneFeature(before, [bastion(2, 0)]);
  });

  it("joins two roads on the board into one when the laid tile's segment meets both", () => {
    const before = boardWithGap(
      { shapeId: "road-straight", at: [0, 0], rotation: 90 },
      { shapeId: "road-straight", at: [2, 0], rotation: 90 },
    );
    const joined = layShapes(before, [
      { shapeId: "road-straight", at: [1, 0], rotation: 90 },
    ]);
    // Turned 270°, the junction's road segments are on the west, north and east, in that order.
    const apart = layShapes(before, [
      { shapeId: "road-junction", at: [1, 0], rotation: 270 },
    ]);

    // FR-28.
    expectOneFeature(joined, [road(0, 0), road(1, 0), road(2, 0)]);
    expectOneFeature(apart, [road(0, 0), road(1, 0, 0)]);
    expectOneFeature(apart, [road(1, 0, 1)]);
    expectOneFeature(apart, [road(2, 0), road(1, 0, 2)]);
  });

  it("joins two bastion segments on one tile when other tiles connect them", () => {
    // The three corners go around the northeast of twin-corner.
    const board = boardWith([
      { shapeId: "corner", at: [0, -1], rotation: 90 },
      { shapeId: "corner", at: [1, -1], rotation: 180 },
      { shapeId: "corner", at: [1, 0], rotation: 270 },
      { shapeId: "twin-corner", at: [0, 0] },
    ]);

    // FR-28.
    expectOneFeature(board, [
      bastion(0, 0, 0),
      bastion(0, 0, 1),
      bastion(0, -1),
      bastion(1, -1),
      bastion(1, 0),
    ]);
  });

  it("ends a road at an outpost", () => {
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
      // FR-30.
      expectOneFeature(board, [road(0, 0)]);
      expectOneFeature(board, [road(2, 0), road(3, 0)]);
    }
  });
});

describe("joining wasteland segments", () => {
  // The wasteland segments of road-crossroads are {NE, EN}, {ES, SE}, {SW, WS} and {WN, NW}, in
  // that order, so each half of an edge is in a segment of its own.
  it.each([
    { pair: "NE faces SE", x: 0, y: -1, centerIndex: 0, laidIndex: 1 },
    { pair: "NW faces SW", x: 0, y: -1, centerIndex: 3, laidIndex: 2 },
    { pair: "EN faces WN", x: 1, y: 0, centerIndex: 0, laidIndex: 3 },
    { pair: "ES faces WS", x: 1, y: 0, centerIndex: 1, laidIndex: 2 },
    { pair: "SE faces NE", x: 0, y: 1, centerIndex: 1, laidIndex: 0 },
    { pair: "SW faces NW", x: 0, y: 1, centerIndex: 2, laidIndex: 3 },
    { pair: "WN faces EN", x: -1, y: 0, centerIndex: 3, laidIndex: 0 },
    { pair: "WS faces ES", x: -1, y: 0, centerIndex: 2, laidIndex: 1 },
  ])("joins where $pair", ({ x, y, centerIndex, laidIndex }) => {
    const board = boardWith([
      { shapeId: "road-crossroads", at: [0, 0] },
      { shapeId: "road-crossroads", at: [x, y] },
    ]);

    // FR-29.
    expectOneFeature(board, [
      wasteland(0, 0, centerIndex),
      wasteland(x, y, laidIndex),
    ]);
  });

  it("joins two wastelands on the board into one when the laid tile's segment meets both", () => {
    // The band's bastion runs north to south between the two wastelands.
    const before = boardWith([
      { shapeId: "band", at: [0, 0] },
      { shapeId: "open", at: [1, 0] },
      { shapeId: "open", at: [1, 1] },
      { shapeId: "open", at: [-1, 0] },
      { shapeId: "open", at: [-1, 1] },
    ]);
    const east = [wasteland(0, 0, 0), wasteland(1, 0), wasteland(1, 1)];
    const west = [wasteland(0, 0, 1), wasteland(-1, 0), wasteland(-1, 1)];
    const joined = layShapes(before, [{ shapeId: "wall", at: [0, 1] }]);

    // FR-29.
    expectOneFeature(before, east);
    expectOneFeature(before, west);
    expectOneFeature(joined, [...east, ...west, wasteland(0, 1)]);
  });

  it("doesn't join across a road", () => {
    // The four bends make a loop, with the first wasteland segment of each inside it.
    const board = boardWith([
      { shapeId: "road-bend", at: [0, 0], rotation: 90 },
      { shapeId: "road-bend", at: [1, 0], rotation: 180 },
      { shapeId: "road-bend", at: [1, 1], rotation: 270 },
      { shapeId: "road-bend", at: [0, 1], rotation: 0 },
    ]);

    for (const index of [0, 1]) {
      // FR-29.
      expectOneFeature(board, [
        wasteland(0, 0, index),
        wasteland(1, 0, index),
        wasteland(1, 1, index),
        wasteland(0, 1, index),
      ]);
    }
  });

  it("doesn't join across a bastion", () => {
    const board = boardWith([
      { shapeId: "band", at: [0, 0] },
      { shapeId: "band", at: [0, 1] },
    ]);

    for (const index of [0, 1]) {
      // FR-29.
      expectOneFeature(board, [wasteland(0, 0, index)]);
      expectOneFeature(board, [wasteland(0, 1, index)]);
    }
  });

  it("doesn't join across an outpost", () => {
    const board = boardWith([
      { shapeId: "outpost", at: [0, 0] },
      { shapeId: "open", at: [1, 0] },
      { shapeId: "open", at: [-1, 0] },
    ]);

    // FR-29.
    expectOneFeature(board, [wasteland(1, 0)]);
    expectOneFeature(board, [wasteland(-1, 0)]);
  });
});
