import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board, Space } from "./board.js";
import { canLayTile, findPlacements } from "./placement.js";
import type { Placement } from "./placement.js";
import type { Rotation } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { EdgeType, Tile } from "./tile.js";

const ROTATIONS: readonly Rotation[] = [0, 90, 180, 270];
const EDGE_TYPES: readonly EdgeType[] = [
  "bastion",
  "road",
  "wasteland",
  "outpost",
];

// Each of these shapes has the same edge type on all four edges.
const SHAPE_WITH_ALL_EDGES: Readonly<Record<EdgeType, string>> = {
  bastion: "full",
  road: "road-crossroads",
  wasteland: "open",
  outpost: "outpost",
};

const CAN_TOUCH: Readonly<Record<EdgeType, readonly EdgeType[]>> = {
  bastion: ["bastion"],
  road: ["road", "outpost"],
  wasteland: ["wasteland", "outpost"],
  outpost: ["road", "wasteland"],
};

const EDGE_PAIRS = EDGE_TYPES.flatMap((laid) =>
  EDGE_TYPES.map((onBoard) => ({
    laid,
    onBoard,
    allowed: CAN_TOUCH[laid].includes(onBoard),
  })),
);

const ADJACENT_SPACES: readonly Space[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

const CORNER_SPACES: readonly Space[] = [
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];

interface LaidShape {
  readonly shapeId: string;
  readonly space: Space;
  readonly rotation?: Rotation;
}

function tileOfShape(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function boardWith(laidShapes: readonly LaidShape[]): Board {
  let board = emptyBoard;
  for (const { shapeId, space, rotation = 0 } of laidShapes) {
    board = layTile(board, space, tileOfShape(shapeId), rotation);
  }
  return board;
}

function allowedRotations(board: Board, space: Space, tile: Tile): Rotation[] {
  return ROTATIONS.filter((rotation) =>
    canLayTile(board, space, tile, rotation),
  );
}

function placementsAt(
  x: number,
  y: number,
  rotations: readonly Rotation[],
): Placement[] {
  return rotations.map((rotation) => ({ space: { x, y }, rotation }));
}

// The fit check's order isn't part of its result.
function expectSamePlacements(
  found: readonly Placement[],
  expected: readonly Placement[],
): void {
  expect(found).toHaveLength(expected.length);
  expect(found).toEqual(expect.arrayContaining([...expected]));
}

describe("canLayTile, on which spaces a tile can go in", () => {
  const open = tileOfShape("open");
  const board = boardWith([
    { shapeId: "open", space: { x: 0, y: 0 } },
    { shapeId: "open", space: { x: 1, y: 0 } },
  ]);

  it("allows an empty space with an adjacent tile", () => {
    // FR-41.
    expect(canLayTile(board, { x: 2, y: 0 }, open, 0)).toBe(true);
  });

  it("rejects a space that holds a tile", () => {
    // FR-41.
    expect(canLayTile(board, { x: 0, y: 0 }, open, 0)).toBe(false);
  });

  it("rejects a space with no tile near it", () => {
    // FR-41.
    expect(canLayTile(board, { x: 3, y: 0 }, open, 0)).toBe(false);
    expect(canLayTile(emptyBoard, { x: 0, y: 0 }, open, 0)).toBe(false);
  });

  it.each(CORNER_SPACES)(
    "rejects the space at $x, $y, which touches a tile only at a corner",
    (space) => {
      const oneTile = boardWith([{ shapeId: "open", space: { x: 0, y: 0 } }]);

      // FR-41.
      expect(canLayTile(oneTile, space, open, 0)).toBe(false);
    },
  );
});

describe("canLayTile, on edge matching", () => {
  it.each(EDGE_PAIRS)(
    "gives $allowed for a $laid edge against a $onBoard edge",
    ({ laid, onBoard, allowed }) => {
      const board = boardWith([
        { shapeId: SHAPE_WITH_ALL_EDGES[onBoard], space: { x: 0, y: 0 } },
      ]);
      const tile = tileOfShape(SHAPE_WITH_ALL_EDGES[laid]);

      for (const space of ADJACENT_SPACES) {
        // FR-42.
        expect(canLayTile(board, space, tile, 0)).toBe(allowed);
      }
    },
  );

  // As drawn, wall has its one bastion edge on the north.
  it.each<{ space: Space; laidRotation: Rotation; boardRotation: Rotation }>([
    { space: { x: 0, y: -1 }, laidRotation: 180, boardRotation: 0 },
    { space: { x: 1, y: 0 }, laidRotation: 270, boardRotation: 90 },
    { space: { x: 0, y: 1 }, laidRotation: 0, boardRotation: 180 },
    { space: { x: -1, y: 0 }, laidRotation: 90, boardRotation: 270 },
  ])(
    "compares the two edges that touch, for the space at $space.x, $space.y",
    ({ space, laidRotation, boardRotation }) => {
      const wall = tileOfShape("wall");

      for (const rotation of ROTATIONS) {
        const board = boardWith([
          { shapeId: "wall", space: { x: 0, y: 0 }, rotation },
        ]);
        const bastionFacesSpace = rotation === boardRotation;
        // FR-42.
        expect(allowedRotations(board, space, wall)).toEqual(
          ROTATIONS.filter(
            (laid) => (laid === laidRotation) === bastionFacesSpace,
          ),
        );
      }
    },
  );

  it("rejects a tile when only some of the edges it shares match", () => {
    const board = boardWith([
      { shapeId: "open", space: { x: 0, y: 0 } },
      { shapeId: "open", space: { x: 1, y: 0 } },
      { shapeId: "full", space: { x: 1, y: 1 } },
    ]);
    const space = { x: 0, y: 1 };

    // FR-42.
    expect(canLayTile(board, space, tileOfShape("open"), 0)).toBe(false);
    expect(canLayTile(board, space, tileOfShape("full"), 0)).toBe(false);
    expect(allowedRotations(board, space, tileOfShape("wall"))).toEqual([90]);
  });
});

describe("canLayTile, on outpost spacing", () => {
  const outpost = tileOfShape("outpost");

  it.each([...ADJACENT_SPACES, ...CORNER_SPACES])(
    "rejects an outpost at $x, $y from another outpost",
    (space) => {
      // The tile beside the center gives each corner space an adjacent tile.
      const beside: LaidShape[] =
        space.x !== 0 && space.y !== 0
          ? [{ shapeId: "open", space: { x: space.x, y: 0 } }]
          : [];
      const center = { x: 0, y: 0 };
      const withOutpost = boardWith([
        { shapeId: "outpost", space: center },
        ...beside,
      ]);
      const withoutOutpost = boardWith([
        { shapeId: "open", space: center },
        ...beside,
      ]);

      // FR-43.
      expect(canLayTile(withOutpost, space, outpost, 0)).toBe(false);
      expect(canLayTile(withoutOutpost, space, outpost, 0)).toBe(true);
    },
  );

  it("allows an outpost two spaces from another outpost", () => {
    const board = boardWith([
      { shapeId: "outpost", space: { x: 0, y: 0 } },
      { shapeId: "open", space: { x: 1, y: 0 } },
    ]);

    // FR-43.
    expect(canLayTile(board, { x: 2, y: 0 }, outpost, 0)).toBe(true);
  });

  it("allows a bastion in a space that touches an outpost only at a corner", () => {
    const board = boardWith([
      { shapeId: "outpost", space: { x: 0, y: 0 } },
      { shapeId: "open", space: { x: 1, y: 0 } },
    ]);

    // FR-43.
    expect(canLayTile(board, { x: 1, y: -1 }, tileOfShape("wall"), 0)).toBe(
      true,
    );
  });
});

// The expected placements are worked out by hand, so they don't come from canLayTile.
describe("findPlacements", () => {
  it("finds every rotation that fits around one tile", () => {
    const board = boardWith([{ shapeId: "wall", space: { x: 0, y: 0 } }]);

    // FR-41, FR-42.
    expectSamePlacements(findPlacements(board, tileOfShape("wall")), [
      ...placementsAt(0, -1, [180]),
      ...placementsAt(1, 0, [0, 90, 180]),
      ...placementsAt(0, 1, [90, 180, 270]),
      ...placementsAt(-1, 0, [0, 180, 270]),
    ]);
  });

  it("finds a space with two adjacent tiles once, where both edges match", () => {
    const board = boardWith([
      { shapeId: "wall", space: { x: 0, y: 0 } },
      { shapeId: "open", space: { x: 1, y: 0 } },
      { shapeId: "open", space: { x: 1, y: -1 } },
    ]);

    // FR-41, FR-42.
    expectSamePlacements(findPlacements(board, tileOfShape("corner")), [
      ...placementsAt(0, -1, [180]),
      ...placementsAt(-1, 0, [180, 270]),
      ...placementsAt(0, 1, [90, 180]),
      ...placementsAt(1, 1, [90, 180]),
      ...placementsAt(2, 0, [0, 90]),
      ...placementsAt(2, -1, [0, 90]),
      ...placementsAt(1, -2, [0, 270]),
    ]);
  });

  it("leaves out each space too close to an outpost for another one", () => {
    const board = boardWith([
      { shapeId: "outpost", space: { x: 0, y: 0 } },
      { shapeId: "open", space: { x: 1, y: 0 } },
    ]);

    // FR-41, FR-42, FR-43.
    expectSamePlacements(
      findPlacements(board, tileOfShape("outpost")),
      placementsAt(2, 0, ROTATIONS),
    );
  });

  it("finds nothing when the tile fits nowhere", () => {
    const board = boardWith([{ shapeId: "open", space: { x: 0, y: 0 } }]);

    // FR-42.
    expect(findPlacements(board, tileOfShape("full"))).toEqual([]);
    // FR-41.
    expect(findPlacements(emptyBoard, tileOfShape("open"))).toEqual([]);
  });
});
