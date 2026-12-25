import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board, Space } from "./board.js";
import { deployEnforcer, findDeployableSegments } from "./deploy.js";
import type { EnforcerSegment, GameState, Player } from "./game-state.js";
import { canLayTile } from "./placement.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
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
  for (const { shapeId, at } of laidShapes) {
    const [x, y] = at;
    const tile = tileOfShape(shapeId);
    if (board !== emptyBoard && !canLayTile(board, { x, y }, tile, 0)) {
      throw new Error(
        `${shapeId} can't be laid at ${String(x)}, ${String(y)}.`,
      );
    }
    board = layTile(board, { x, y }, tile, 0);
  }
  return board;
}

function gameWith(
  laidShapes: readonly LaidShape[],
  players: readonly Player[] = [red, blue],
): GameState {
  return {
    board: boardWith(laidShapes),
    players,
    deployedEnforcers: [],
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

describe("deploying on the laid tile", () => {
  it.each(shapeCatalog.shapes.map(({ id }) => id))(
    "lets a player deploy on any segment of a laid %s tile",
    (shapeId) => {
      const laidSpace = { x: 0, y: 0 };
      const gameState = gameWith([{ shapeId, at: [0, 0] }]);

      // FR-52.
      expectSameSegments(
        findDeployableSegments(gameState, "red", laidSpace),
        everySegmentOf(tileOfShape(shapeId), laidSpace),
      );
    },
  );

  it.each([
    { shapeId: "twin-walls", segment: segmentAt("bastion", 0, 0, 1) },
    { shapeId: "road-junction", segment: segmentAt("road", 0, 0, 2) },
    { shapeId: "band", segment: segmentAt("wasteland", 0, 0, 1) },
    { shapeId: "outpost", segment: segmentAt("outpost", 0, 0) },
  ])(
    "puts one enforcer from the player's supply on a $segment.type segment",
    ({ shapeId, segment }) => {
      const gameState = gameWith([{ shapeId, at: [0, 0] }]);
      const sameGameState = gameWith([{ shapeId, at: [0, 0] }]);

      const after = deployed(gameState, "blue", { x: 0, y: 0 }, segment);

      // FR-52.
      expect(after.deployedEnforcers).toEqual([{ playerId: "blue", segment }]);
      expect(after.players).toEqual([red, { ...blue, enforcerSupply: 2 }]);
      expect(after.board).toEqual(sameGameState.board);
      // TD-1: the resulting game state is a new one, and the given one stays as it was.
      expect(gameState).toEqual(sameGameState);
    },
  );

  it("lets a player deploy only one enforcer on the laid tile", () => {
    const laidSpace = { x: 0, y: 0 };
    const gameState = gameWith([{ shapeId: "wall-road", at: [0, 0] }]);

    const after = deployed(
      gameState,
      "red",
      laidSpace,
      segmentAt("bastion", 0, 0),
    );

    // FR-52.
    expect(findDeployableSegments(after, "red", laidSpace)).toEqual([]);
    expect(
      deployEnforcer(after, {
        playerId: "red",
        laidSpace,
        segment: segmentAt("road", 0, 0),
      }),
    ).toBeUndefined();
  });

  it.each([
    {
      name: "on another tile, on a feature the laid tile joined",
      segment: segmentAt("road", 0, 0),
    },
    {
      name: "on another tile, on a feature the laid tile isn't part of",
      segment: segmentAt("bastion", 0, -1),
    },
    { name: "in an empty space", segment: segmentAt("road", 5, 5) },
    {
      name: "with an index the laid tile doesn't have",
      segment: segmentAt("road", 0, 1, 1),
    },
    {
      name: "of a type the laid tile doesn't have",
      segment: segmentAt("outpost", 0, 1),
    },
  ])("rejects a segment $name", ({ segment }) => {
    const laidSpace = { x: 0, y: 1 };
    const gameState = gameWith([
      { shapeId: "wall-gate", at: [0, -1] },
      { shapeId: "road-straight", at: [0, 0] },
      { shapeId: "road-straight", at: [0, 1] },
    ]);

    // FR-52.
    expectSameSegments(findDeployableSegments(gameState, "red", laidSpace), [
      segmentAt("road", 0, 1),
      segmentAt("wasteland", 0, 1, 0),
      segmentAt("wasteland", 0, 1, 1),
    ]);
    expect(
      deployEnforcer(gameState, { playerId: "red", laidSpace, segment }),
    ).toBeUndefined();
  });
});

describe("deploying with an empty enforcer supply", () => {
  it("gives only the player with the empty supply nothing to deploy on", () => {
    const laidSpace = { x: 0, y: 0 };
    const segment = segmentAt("road", 0, 0);
    const gameState = gameWith(
      [{ shapeId: "road-straight", at: [0, 0] }],
      [
        { ...red, enforcerSupply: 0 },
        { ...blue, enforcerSupply: 1 },
      ],
    );

    const after = deployed(gameState, "blue", laidSpace, segment);

    // FR-54.
    expect(findDeployableSegments(gameState, "red", laidSpace)).toEqual([]);
    expect(
      deployEnforcer(gameState, { playerId: "red", laidSpace, segment }),
    ).toBeUndefined();
    // FR-52: a player can deploy the last enforcer in their supply.
    expect(after.players).toContainEqual({ ...blue, enforcerSupply: 0 });
  });
});
