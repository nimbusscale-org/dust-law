import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board, Space } from "./board.js";
import { deployEnforcer, findDeployableSegments } from "./deploy.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
  Player,
} from "./game-state.js";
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

const red: Player = { id: "red", enforcerSupply: 5, pointsTotal: 12, hand: [] };
const blue: Player = {
  id: "blue",
  enforcerSupply: 3,
  pointsTotal: 4,
  hand: [],
};

function tileOfShape(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function boardWith(laidShapes: readonly LaidShape[]): Board {
  let board = emptyBoard;
  for (const { shapeId, at, rotation = 0, hostileSegment } of laidShapes) {
    const [x, y] = at;
    const shapeTile = tileOfShape(shapeId);
    const tile =
      hostileSegment === undefined
        ? shapeTile
        : { ...shapeTile, hostileSegment };
    if (board !== emptyBoard && !canLayTile(board, { x, y }, tile, rotation)) {
      throw new Error(
        `${shapeId} can't be laid at ${String(x)}, ${String(y)}.`,
      );
    }
    board = layTile(board, { x, y }, tile, rotation);
  }
  return board;
}

function gameWith(
  laidShapes: readonly LaidShape[],
  deployedEnforcers: readonly DeployedEnforcer[] = [],
): GameState {
  return {
    board: boardWith(laidShapes),
    players: [red, blue],
    deployedEnforcers,
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
    tileSupply: 0,
    currentPlayerId: "red",
    discards: [],
    step: { name: "lay" },
  };
}

function segmentAt(
  type: EnforcerSegment["type"],
  x: number,
  y: number,
  index = 0,
): EnforcerSegment {
  return { space: { x, y }, type, index };
}

function segmentsOfType(
  type: EnforcerSegment["type"],
  count: number,
  { x, y }: Space,
): EnforcerSegment[] {
  return Array.from({ length: count }, (unused, index) =>
    segmentAt(type, x, y, index),
  );
}

function everySegmentOf(tile: Tile, space: Space): EnforcerSegment[] {
  return [
    ...segmentsOfType("bastion", tile.bastionSegments.length, space),
    ...segmentsOfType("road", tile.roadSegments.length, space),
    ...segmentsOfType("wasteland", tile.wastelandSegments.length, space),
    ...segmentsOfType("outpost", tile.hasOutpost ? 1 : 0, space),
  ];
}

// The order of the deployable segments isn't part of the result.
function expectSameSegments(
  actual: readonly EnforcerSegment[],
  expected: readonly EnforcerSegment[],
): void {
  expect(actual).toHaveLength(expected.length);
  expect(actual).toEqual(expect.arrayContaining([...expected]));
}

function deployed(
  gameState: GameState,
  playerId: string,
  laidSpace: Space,
  segment: EnforcerSegment,
): GameState {
  const result = deployEnforcer(gameState, { playerId, laidSpace, segment });
  if (result === undefined) {
    throw new Error(`Deploying on ${JSON.stringify(segment)} was rejected.`);
  }
  return result;
}

describe("deploying on a feature with an enforcer on it", () => {
  // Three tiles in a column, with the enforcer on the first one and the last one just laid.
  it.each(
    [
      {
        shapeId: "band",
        type: "bastion" as const,
        open: [
          segmentAt("wasteland", 0, 2, 0),
          segmentAt("wasteland", 0, 2, 1),
        ],
      },
      {
        shapeId: "road-straight",
        type: "road" as const,
        open: [
          segmentAt("wasteland", 0, 2, 0),
          segmentAt("wasteland", 0, 2, 1),
        ],
      },
      {
        shapeId: "road-straight",
        type: "wasteland" as const,
        open: [segmentAt("road", 0, 2), segmentAt("wasteland", 0, 2, 1)],
      },
    ].flatMap((feature) => [
      { ...feature, owner: "red" },
      { ...feature, owner: "blue" },
    ]),
  )(
    "keeps red off a $type with an enforcer of $owner two tiles away",
    ({ shapeId, type, open, owner }) => {
      const laidSpace = { x: 0, y: 2 };
      const gameState = gameWith(
        [
          { shapeId, at: [0, 0] },
          { shapeId, at: [0, 1] },
          { shapeId, at: [0, 2] },
        ],
        [{ playerId: owner, segment: segmentAt(type, 0, 0) }],
      );

      // FR-53.
      expectSameSegments(
        findDeployableSegments(gameState, "red", laidSpace),
        open,
      );
      expect(
        deployEnforcer(gameState, {
          playerId: "red",
          laidSpace,
          segment: segmentAt(type, 0, 2),
        }),
      ).toBeUndefined();
    },
  );

  it("counts the whole feature when other tiles connect two of the laid tile's segments", () => {
    // The three corners go around the northeast of twin-corner, and join its two bastion segments.
    const gameState = gameWith(
      [
        { shapeId: "corner", at: [0, -1], rotation: 90 },
        { shapeId: "corner", at: [1, -1], rotation: 180 },
        { shapeId: "corner", at: [1, 0], rotation: 270 },
        { shapeId: "twin-corner", at: [0, 0] },
      ],
      [{ playerId: "blue", segment: segmentAt("bastion", 0, -1) }],
    );

    // FR-53.
    expectSameSegments(
      findDeployableSegments(gameState, "red", { x: 0, y: 0 }),
      [segmentAt("wasteland", 0, 0)],
    );
  });

  it("keeps an outpost apart from a road that ends at it", () => {
    const outpostLaid = gameWith(
      [
        { shapeId: "road-straight", at: [0, 0], rotation: 90 },
        { shapeId: "outpost", at: [1, 0] },
      ],
      [{ playerId: "blue", segment: segmentAt("road", 0, 0) }],
    );
    const roadLaid = gameWith(
      [
        { shapeId: "outpost", at: [0, 0] },
        { shapeId: "road-straight", at: [1, 0], rotation: 90 },
      ],
      [{ playerId: "blue", segment: segmentAt("outpost", 0, 0) }],
    );

    // FR-53.
    expect(findDeployableSegments(outpostLaid, "red", { x: 1, y: 0 })).toEqual([
      segmentAt("outpost", 1, 0),
    ]);
    expect(
      findDeployableSegments(roadLaid, "red", { x: 1, y: 0 }),
    ).toContainEqual(segmentAt("road", 1, 0));
  });

  it("leaves both enforcers in place when the laid tile joins their roads", () => {
    const laidSpace = { x: 1, y: 0 };
    const both: readonly DeployedEnforcer[] = [
      { playerId: "red", segment: segmentAt("road", 0, 0) },
      { playerId: "blue", segment: segmentAt("road", 2, 0) },
    ];
    // The open tiles keep every tile adjacent to another until the last one fills the gap.
    const gameState = gameWith(
      [
        { shapeId: "road-straight", at: [0, 0], rotation: 90 },
        { shapeId: "open", at: [0, 1] },
        { shapeId: "open", at: [1, 1] },
        { shapeId: "open", at: [2, 1] },
        { shapeId: "road-straight", at: [2, 0], rotation: 90 },
        { shapeId: "road-straight", at: [1, 0], rotation: 90 },
      ],
      both,
    );
    const segment = segmentAt("wasteland", 1, 0);

    const after = deployed(gameState, "red", laidSpace, segment);

    // FR-53, FR-55.
    expect(after.deployedEnforcers).toHaveLength(3);
    expect(after.deployedEnforcers).toEqual(
      expect.arrayContaining([...both, { playerId: "red", segment }]),
    );
    // FR-53.
    expect(
      deployEnforcer(gameState, {
        playerId: "red",
        laidSpace,
        segment: segmentAt("road", 1, 0),
      }),
    ).toBeUndefined();
  });
});

describe("deploying on a feature with a hostile on it", () => {
  it.each(
    [
      { shapeId: "band", type: "bastion" as const },
      { shapeId: "road-straight", type: "road" as const },
      { shapeId: "road-straight", type: "wasteland" as const },
    ].flatMap((feature) => [
      { ...feature, tileName: "laid", hostileY: 1 },
      { ...feature, tileName: "other", hostileY: 0 },
    ]),
  )(
    "lets a player deploy on a $type with a hostile on its $tileName tile",
    ({ shapeId, type, hostileY }) => {
      const laidSpace = { x: 0, y: 1 };
      const segment = segmentAt(type, 0, 1);
      const gameState = gameWith(
        [0, 1].map((y) => ({
          shapeId,
          at: [0, y] as const,
          ...(y === hostileY ? { hostileSegment: { type, index: 0 } } : {}),
        })),
      );

      // FR-53.
      expectSameSegments(
        findDeployableSegments(gameState, "red", laidSpace),
        everySegmentOf(tileOfShape(shapeId), laidSpace),
      );
      expect(
        deployed(gameState, "red", laidSpace, segment).deployedEnforcers,
      ).toEqual([{ playerId: "red", segment }]);
    },
  );
});
