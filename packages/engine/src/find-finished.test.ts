import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { findFinished } from "./finish.js";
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

function openTiles(
  ...spaces: readonly (readonly [x: number, y: number])[]
): readonly LaidShape[] {
  return spaces.map((at) => ({ shapeId: "open", at }));
}

// Lays the last tile, and lists what it finished as sorted text, since the order of the lists
// isn't part of the result. A segment is written "x,y #index".
function finishedByLast(
  before: readonly LaidShape[],
  last: LaidShape,
): { readonly features: string[]; readonly outposts: string[] } {
  const board = layShapes(boardWith(before), [last]);
  const [x, y] = last.at;
  const { features, outposts } = findFinished(board, { x, y });
  return {
    features: features
      .map(({ type, segments }) => {
        const listed = segments.map(
          ({ space, index }) =>
            `${String(space.x)},${String(space.y)} #${String(index)}`,
        );
        return `${type}: ${listed.sort().join(" | ")}`;
      })
      .sort(),
    outposts: outposts
      .map((space) => `${String(space.x)},${String(space.y)}`)
      .sort(),
  };
}

// The four adjacent spaces come first, so each corner is next to a laid tile when its turn comes.
const SURROUNDING = openTiles(
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
);

describe("the bastions and roads a laid tile finished", () => {
  it("lists none when the tile leaves its bastion and its road open", () => {
    const finished = finishedByLast([{ shapeId: "wall-gate", at: [0, 0] }], {
      shapeId: "wall-gate",
      at: [1, 0],
    });

    // FR-56, FR-57.
    expect(finished).toEqual({ features: [], outposts: [] });
  });

  it("lists a bastion and a road that the same tile finished", () => {
    const finished = finishedByLast(
      [
        { shapeId: "wall", at: [0, -1], rotation: 180 },
        ...openTiles([1, -1], [1, 0], [1, 1]),
        { shapeId: "wall-gate", at: [0, 1], rotation: 180 },
      ],
      { shapeId: "wall-gate", at: [0, 0] },
    );

    // FR-56, FR-57.
    expect(finished).toEqual({
      features: ["bastion: 0,-1 #0 | 0,0 #0", "road: 0,0 #0 | 0,1 #0"],
      outposts: [],
    });
  });

  it("lists two bastions that the same tile finished", () => {
    const finished = finishedByLast(
      [
        { shapeId: "wall", at: [0, -1], rotation: 180 },
        ...openTiles([1, -1], [1, 0], [1, 1]),
        { shapeId: "wall", at: [0, 1] },
      ],
      { shapeId: "twin-walls", at: [0, 0] },
    );

    // FR-56.
    expect(finished.features).toEqual([
      "bastion: 0,-1 #0 | 0,0 #0",
      "bastion: 0,0 #1 | 0,1 #0",
    ]);
  });

  it("lists a bastion once when the tile has two of its segments", () => {
    // The three corners join the two bastion segments of twin-corner around its northeast.
    const finished = finishedByLast(
      [
        { shapeId: "corner", at: [0, -1], rotation: 90 },
        { shapeId: "corner", at: [1, -1], rotation: 180 },
        { shapeId: "corner", at: [1, 0], rotation: 270 },
      ],
      { shapeId: "twin-corner", at: [0, 0] },
    );

    // FR-56.
    expect(finished.features).toEqual([
      "bastion: 0,-1 #0 | 0,0 #0 | 0,0 #1 | 1,-1 #0 | 1,0 #0",
    ]);
  });

  it("leaves out features that were finished before the tile was laid", () => {
    // The two gates finish the road between them. The outpost is south of one of them.
    const finished = finishedByLast(
      [
        { shapeId: "wall-gate", at: [0, 0], rotation: 270 },
        { shapeId: "wall-gate", at: [1, 0], rotation: 90 },
        { shapeId: "wall", at: [-1, 0], rotation: 90 },
      ],
      { shapeId: "outpost", at: [0, 1] },
    );

    // FR-59: only what the laid tile finished is listed.
    expect(finished).toEqual({ features: [], outposts: [] });
  });
});

describe("the roads a laid outpost finished", () => {
  it.each<{ side: string; gate: LaidShape }>([
    { side: "north", gate: { shapeId: "wall-gate", at: [0, -1], rotation: 0 } },
    { side: "east", gate: { shapeId: "wall-gate", at: [1, 0], rotation: 90 } },
    {
      side: "south",
      gate: { shapeId: "wall-gate", at: [0, 1], rotation: 180 },
    },
    {
      side: "west",
      gate: { shapeId: "wall-gate", at: [-1, 0], rotation: 270 },
    },
  ])("lists a road on the tile to its $side", ({ gate }) => {
    const finished = finishedByLast([gate], { shapeId: "outpost", at: [0, 0] });

    // FR-57.
    expect(finished).toEqual({
      features: [`road: ${gate.at.join(",")} #0`],
      outposts: [],
    });
  });

  it("leaves out a road that's still open at its other end", () => {
    const finished = finishedByLast(
      [
        { shapeId: "wall-gate", at: [-1, 0], rotation: 270 },
        ...openTiles([-1, 1], [0, 1], [1, 1]),
        { shapeId: "road-straight", at: [1, 0], rotation: 90 },
      ],
      { shapeId: "outpost", at: [0, 0] },
    );

    // FR-57.
    expect(finished.features).toEqual(["road: -1,0 #0"]);
  });

  it("lists a road once when both its ends are at the outpost", () => {
    const finished = finishedByLast(
      [
        { shapeId: "road-bend", at: [1, 0], rotation: 180 },
        { shapeId: "road-bend", at: [1, 1], rotation: 270 },
        { shapeId: "road-bend", at: [0, 1], rotation: 0 },
      ],
      { shapeId: "outpost", at: [0, 0] },
    );

    // FR-57.
    expect(finished.features).toEqual(["road: 0,1 #0 | 1,0 #0 | 1,1 #0"]);
  });
});

describe("the outposts a laid tile finished", () => {
  it.each(SURROUNDING)(
    "lists an outpost whose last empty space was at $at",
    (last) => {
      const finished = finishedByLast(
        [
          { shapeId: "outpost", at: [0, 0] },
          ...SURROUNDING.filter((laid) => laid !== last),
        ],
        last,
      );

      // FR-58, FR-59.
      expect(finished).toEqual({ features: [], outposts: ["0,0"] });
    },
  );

  it("lists the laid tile's own outpost", () => {
    const ring = openTiles(
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    );
    const outpost: LaidShape = { shapeId: "outpost", at: [0, 0] };

    // FR-58.
    expect(finishedByLast(ring, outpost).outposts).toEqual(["0,0"]);
    expect(finishedByLast(ring.slice(0, -1), outpost).outposts).toEqual([]);
  });

  it("lists two outposts that the same tile finished", () => {
    const finished = finishedByLast(
      [
        { shapeId: "outpost", at: [0, 0] },
        ...openTiles([0, -1], [1, -1], [2, -1], [3, -1], [3, 0], [3, 1]),
        ...openTiles([2, 1], [1, 0], [-1, -1], [-1, 0], [-1, 1], [0, 1]),
        { shapeId: "outpost", at: [2, 0] },
      ],
      { shapeId: "open", at: [1, 1] },
    );

    // FR-58, FR-59.
    expect(finished.outposts).toEqual(["0,0", "2,0"]);
  });

  it("leaves out an outpost that was finished before the tile was laid", () => {
    const finished = finishedByLast(
      [{ shapeId: "outpost", at: [0, 0] }, ...SURROUNDING],
      { shapeId: "open", at: [2, 0] },
    );

    // FR-59: only what the laid tile finished is listed.
    expect(finished.outposts).toEqual([]);
  });
});
