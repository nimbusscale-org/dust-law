import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { deployEnforcer } from "./deploy.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
  Player,
} from "./game-state.js";
import { canLayTile } from "./placement.js";
import type { Rotation } from "./rotation.js";
import { scoreLaidTile } from "./score.js";
import type { ScoredFeature } from "./score.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { HostileSegment, Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
  readonly rotation?: Rotation;
  readonly hostileSegment?: HostileSegment;
}

const red: Player = { id: "red", enforcerSupply: 4, pointsTotal: 12 };
const blue: Player = { id: "blue", enforcerSupply: 3, pointsTotal: 5 };
const green: Player = { id: "green", enforcerSupply: 0, pointsTotal: 0 };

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
    players: [red, blue, green],
    deployedEnforcers,
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
  };
}

function enforcer(
  playerId: string,
  type: EnforcerSegment["type"],
  [x, y]: readonly [x: number, y: number],
  index = 0,
): DeployedEnforcer {
  return { playerId, segment: { space: { x, y }, type, index } };
}

// The segments and the awards become sorted text, since their order isn't part of the result. A
// segment is written "x,y #index".
function summaryOf({ type, segments, points, awards }: ScoredFeature): {
  readonly type: string;
  readonly segments: readonly string[];
  readonly points: number;
  readonly awards: readonly string[];
} {
  return {
    type,
    segments: segments
      .map(
        ({ space, index }) =>
          `${String(space.x)},${String(space.y)} #${String(index)}`,
      )
      .sort(),
    points,
    awards: awards
      .map((award) => `${award.playerId} ${String(award.points)}`)
      .sort(),
  };
}

function pointsTotals({ players }: GameState): Record<string, number> {
  return Object.fromEntries(
    players.map(({ id, pointsTotal }) => [id, pointsTotal]),
  );
}

function enforcerSupplies({ players }: GameState): Record<string, number> {
  return Object.fromEntries(
    players.map(({ id, enforcerSupply }) => [id, enforcerSupply]),
  );
}

// Sorted by type, since the order of the scored features isn't part of the result.
function summariesOf(
  scoredFeatures: readonly ScoredFeature[],
): ReturnType<typeof summaryOf>[] {
  return scoredFeatures
    .map((scoredFeature) => summaryOf(scoredFeature))
    .sort((a, b) => a.type.localeCompare(b.type));
}

describe("scoring what a laid tile finished", () => {
  it("scores a bastion, a road and an outpost at its corner once each", () => {
    const stays = enforcer("blue", "wasteland", [1, 0]);
    const before = gameWith(
      [
        { shapeId: "wall", at: [0, -1], rotation: 180 },
        { shapeId: "open", at: [1, -1] },
        { shapeId: "open", at: [1, 0] },
        { shapeId: "outpost", at: [1, 1] },
        { shapeId: "wall-gate", at: [0, 1], rotation: 180 },
        { shapeId: "wall", at: [0, 2] },
        { shapeId: "open", at: [1, 2] },
        { shapeId: "open", at: [2, 2] },
        { shapeId: "open", at: [2, 1] },
        { shapeId: "open", at: [2, 0] },
        { shapeId: "wall-gate", at: [0, 0] },
      ],
      [
        enforcer("red", "bastion", [0, -1]),
        enforcer("blue", "road", [0, 1]),
        enforcer("red", "outpost", [1, 1]),
        stays,
      ],
    );

    const { gameState, scoredFeatures } = scoreLaidTile(before, { x: 0, y: 0 });

    // FR-59, FR-60.
    expect(summariesOf(scoredFeatures)).toEqual([
      {
        type: "bastion",
        segments: ["0,-1 #0", "0,0 #0"],
        points: 4,
        awards: ["red 4"],
      },
      {
        type: "outpost",
        segments: ["1,1 #0"],
        points: 6,
        awards: ["red 6"],
      },
      {
        type: "road",
        segments: ["0,0 #0", "0,1 #0"],
        points: 2,
        awards: ["blue 2"],
      },
    ]);
    expect(pointsTotals(gameState)).toEqual({ red: 22, blue: 7, green: 0 });
    // FR-69.
    expect(enforcerSupplies(gameState)).toEqual({ red: 6, blue: 4, green: 0 });
    expect(gameState.deployedEnforcers).toEqual([stays]);
  });

  it("scores a bastion once when the laid tile has two of its segments", () => {
    const { gameState, scoredFeatures } = scoreLaidTile(
      gameWith(
        [
          { shapeId: "corner", at: [0, -1], rotation: 90 },
          { shapeId: "corner", at: [1, -1], rotation: 180 },
          { shapeId: "corner", at: [1, 0], rotation: 270 },
          { shapeId: "twin-corner", at: [0, 0] },
        ],
        [enforcer("green", "bastion", [1, -1])],
      ),
      { x: 0, y: 0 },
    );

    // FR-59.
    expect(summariesOf(scoredFeatures)).toEqual([
      {
        type: "bastion",
        segments: ["0,-1 #0", "0,0 #0", "0,0 #1", "1,-1 #0", "1,0 #0"],
        points: 8,
        awards: ["green 8"],
      },
    ]);
    expect(pointsTotals(gameState)).toEqual({ red: 12, blue: 5, green: 8 });
  });

  it.each<{ hostiles: string; hostile: Pick<LaidShape, "hostileSegment"> }>([
    { hostiles: "no hostile", hostile: {} },
    {
      hostiles: "a hostile",
      hostile: { hostileSegment: { type: "bastion", index: 0 } },
    },
  ])(
    "lists a finished bastion with no enforcer and $hostiles, with no awards",
    ({ hostile }) => {
      const { gameState, scoredFeatures } = scoreLaidTile(
        gameWith([
          { shapeId: "wall", at: [0, 0], ...hostile },
          { shapeId: "wall", at: [0, -1], rotation: 180 },
        ]),
        { x: 0, y: -1 },
      );

      // FR-59, FR-64.
      expect(summariesOf(scoredFeatures)).toEqual([
        {
          type: "bastion",
          segments: ["0,-1 #0", "0,0 #0"],
          points: 4,
          awards: [],
        },
      ]);
      expect(pointsTotals(gameState)).toEqual({ red: 12, blue: 5, green: 0 });
    },
  );

  it("scores nothing when the tile leaves its bastion and its road open", () => {
    const deployedEnforcers = [
      enforcer("red", "road", [0, 0]),
      enforcer("blue", "bastion", [0, 1]),
    ];
    const { gameState, scoredFeatures } = scoreLaidTile(
      gameWith(
        [
          { shapeId: "road-straight", at: [0, 0] },
          { shapeId: "wall-gate", at: [0, 1], rotation: 180 },
        ],
        deployedEnforcers,
      ),
      { x: 0, y: 1 },
    );

    // FR-59: only what the laid tile finished is scored.
    expect(scoredFeatures).toEqual([]);
    expect(pointsTotals(gameState)).toEqual({ red: 12, blue: 5, green: 0 });
    expect(enforcerSupplies(gameState)).toEqual({ red: 4, blue: 3, green: 0 });
    expect(gameState.deployedEnforcers).toHaveLength(2);
    expect(gameState.deployedEnforcers).toEqual(
      expect.arrayContaining(deployedEnforcers),
    );
  });
});

describe("a wasteland during play", () => {
  it("isn't scored when the laid tile closes it off", () => {
    // The wasteland is only on these two tiles, with bastions on every other side.
    const onWasteland = enforcer("red", "wasteland", [0, 0]);
    const { gameState, scoredFeatures } = scoreLaidTile(
      gameWith(
        [
          { shapeId: "wide", at: [0, 0] },
          { shapeId: "wide", at: [0, 1], rotation: 180 },
        ],
        [onWasteland],
      ),
      { x: 0, y: 1 },
    );

    // FR-60.
    expect(scoredFeatures).toEqual([]);
    expect(pointsTotals(gameState)).toEqual({ red: 12, blue: 5, green: 0 });
    expect(gameState.deployedEnforcers).toEqual([onWasteland]);
  });

  it("isn't scored when the laid tile finishes a bastion it borders", () => {
    const onWasteland = enforcer("red", "wasteland", [0, 0]);
    const { gameState, scoredFeatures } = scoreLaidTile(
      gameWith(
        [
          { shapeId: "wall", at: [0, 0] },
          { shapeId: "wall", at: [0, -1], rotation: 180 },
        ],
        [onWasteland],
      ),
      { x: 0, y: -1 },
    );

    // FR-60.
    expect(scoredFeatures.map(({ type }) => type)).toEqual(["bastion"]);
    expect(pointsTotals(gameState)).toEqual({ red: 12, blue: 5, green: 0 });
    expect(gameState.deployedEnforcers).toEqual([onWasteland]);
  });
});

describe("an enforcer deployed on what its own tile finished", () => {
  it("scores and goes back in the same turn", () => {
    const laidSpace = { x: 0, y: 0 };
    const before: GameState = {
      ...gameWith([
        { shapeId: "wall-gate", at: [0, 1], rotation: 180 },
        { shapeId: "wall-gate", at: [0, 0] },
      ]),
      players: [{ ...red, enforcerSupply: 1 }, blue],
    };
    const deployed = deployEnforcer(before, {
      playerId: "red",
      laidSpace,
      segment: { space: laidSpace, type: "road", index: 0 },
    });
    if (deployed === undefined) {
      throw new Error("Deploying on the road was rejected.");
    }

    const { gameState, scoredFeatures } = scoreLaidTile(deployed, laidSpace);

    // FR-66.
    expect(summariesOf(scoredFeatures)).toEqual([
      {
        type: "road",
        segments: ["0,0 #0", "0,1 #0"],
        points: 2,
        awards: ["red 2"],
      },
    ]);
    expect(pointsTotals(gameState)).toEqual({ red: 14, blue: 5 });
    // FR-69.
    expect(enforcerSupplies(deployed)).toEqual({ red: 0, blue: 3 });
    expect(enforcerSupplies(gameState)).toEqual({ red: 1, blue: 3 });
    expect(gameState.deployedEnforcers).toEqual([]);
  });
});
