import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board, Space } from "./board.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
  Player,
} from "./game-state.js";
import { leaveGarrison } from "./garrison.js";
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

function gameWith(
  laidShapes: readonly LaidShape[],
  deployedEnforcers: readonly DeployedEnforcer[] = [],
): GameState {
  return {
    board: layShapes(emptyBoard, laidShapes),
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

function segmentText({ space, type, index }: EnforcerSegment): string {
  return `${String(space.x)},${String(space.y)} ${type} #${String(index)}`;
}

// Sorted text, since the order of the enforcers isn't part of the result. A garrison's text ends
// in "garrison".
function enforcerTexts({ deployedEnforcers }: GameState): readonly string[] {
  return deployedEnforcers
    .map(({ playerId, segment, isGarrison }) =>
      [
        playerId,
        segmentText(segment),
        ...(isGarrison === undefined
          ? []
          : [isGarrison ? "garrison" : "false"]),
      ].join(" "),
    )
    .sort();
}

function enforcerSupplies({ players }: GameState): Record<string, number> {
  return Object.fromEntries(
    players.map(({ id, enforcerSupply }) => [id, enforcerSupply]),
  );
}

function pointsTotals({ players }: GameState): Record<string, number> {
  return Object.fromEntries(
    players.map(({ id, pointsTotal }) => [id, pointsTotal]),
  );
}

// The lists become sorted text, since their order isn't part of the result.
function summaryOf({
  type,
  awards,
  garrisonBonuses,
  cancelledHostileCount,
}: ScoredFeature): {
  readonly type: string;
  readonly awards: readonly string[];
  readonly garrisonBonuses: readonly string[];
  readonly cancelledHostileCount: number;
} {
  return {
    type,
    awards: awards
      .map(({ playerId, points }) => `${playerId} ${String(points)}`)
      .sort(),
    garrisonBonuses: garrisonBonuses
      .map(
        ({ playerId, garrisonSegment, points }) =>
          `${playerId} ${segmentText(garrisonSegment)}: ${String(points)}`,
      )
      .sort(),
    cancelledHostileCount,
  };
}

function leave(
  gameState: GameState,
  playerId: string,
  at: readonly [x: number, y: number],
  laidSpace: Space,
): GameState {
  const { segment } = enforcer(playerId, "bastion", at);
  const left = leaveGarrison(gameState, { playerId, laidSpace, segment });
  if (left === undefined) {
    throw new Error(`${playerId} couldn't leave ${segmentText(segment)}.`);
  }
  return left;
}

// Sorted by type, since the order of the scored features isn't part of the result.
function summariesOf(
  scoredFeatures: readonly ScoredFeature[],
): ReturnType<typeof summaryOf>[] {
  return scoredFeatures
    .map((scoredFeature) => summaryOf(scoredFeature))
    .sort((a, b) => a.type.localeCompare(b.type));
}

describe("a garrison in a bastion that's scored", () => {
  // Worth 6 points, and finished by the tile at 0, 2.
  const laidSpace = { x: 0, y: 2 };
  const bastion: readonly LaidShape[] = [
    { shapeId: "wall", at: [0, 0], rotation: 180 },
    { shapeId: "band", at: [0, 1] },
    { shapeId: "wall", at: [0, 2] },
  ];

  it("counts as a judge and stays, while the other judges go back", () => {
    const before = gameWith(bastion, [
      enforcer("red", "bastion", [0, 0]),
      enforcer("red", "bastion", [0, 1]),
      enforcer("blue", "bastion", [0, 2]),
    ]);

    const { gameState, scoredFeatures } = scoreLaidTile(
      leave(before, "red", [0, 0], laidSpace),
      laidSpace,
    );

    // FR-74.
    expect(summariesOf(scoredFeatures)).toEqual([
      {
        type: "bastion",
        awards: ["red 6"],
        garrisonBonuses: [],
        cancelledHostileCount: 0,
      },
    ]);
    expect(pointsTotals(gameState)).toEqual({ red: 18, blue: 5, green: 0 });
    // FR-69, FR-75.
    expect(enforcerSupplies(gameState)).toEqual({ red: 5, blue: 4, green: 0 });
    expect(enforcerTexts(gameState)).toEqual(["red 0,0 bastion #0 garrison"]);
  });
});

describe("a garrison bonus and when the garrison was left", () => {
  it("is paid for a road the same tile finished", () => {
    const laidSpace = { x: 0, y: 0 };
    const before = gameWith(
      [
        { shapeId: "wall-gate", at: [0, 1], rotation: 180 },
        { shapeId: "wall-gate", at: [0, 0] },
        { shapeId: "wall", at: [0, -1], rotation: 180 },
      ],
      [enforcer("red", "bastion", [0, -1]), enforcer("blue", "road", [0, 1])],
    );

    const { gameState, scoredFeatures } = scoreLaidTile(
      leave(before, "red", [0, -1], laidSpace),
      laidSpace,
    );

    // FR-76, FR-77.
    expect(summariesOf(scoredFeatures)).toEqual([
      {
        type: "bastion",
        awards: ["red 4"],
        garrisonBonuses: [],
        cancelledHostileCount: 0,
      },
      {
        type: "road",
        awards: ["blue 2"],
        garrisonBonuses: ["red 0,-1 bastion #0: 2"],
        cancelledHostileCount: 0,
      },
    ]);
    expect(pointsTotals(gameState)).toEqual({ red: 18, blue: 7, green: 0 });
  });

  it("is paid for a later road, and not for an earlier one", () => {
    // The bastion runs north to south through 0, 0, with a road out of each side.
    const eastRoad = scoreLaidTile(
      gameWith([
        { shapeId: "gatehouse", at: [0, 0] },
        { shapeId: "wall-gate", at: [1, 0], rotation: 90 },
      ]),
      { x: 1, y: 0 },
    );
    const bastionEnd = { x: 0, y: 1 };
    const bastionLaid: GameState = {
      ...eastRoad.gameState,
      board: layShapes(eastRoad.gameState.board, [
        { shapeId: "wall", at: [0, -1], rotation: 180 },
        { shapeId: "wall", at: [0, 1] },
      ]),
      deployedEnforcers: [enforcer("red", "bastion", [0, 1])],
    };
    const bastion = scoreLaidTile(
      leave(bastionLaid, "red", [0, 1], bastionEnd),
      bastionEnd,
    );
    const westRoad = scoreLaidTile(
      {
        ...bastion.gameState,
        board: layShapes(bastion.gameState.board, [
          { shapeId: "wall-gate", at: [-1, 0], rotation: 270 },
        ]),
      },
      { x: -1, y: 0 },
    );

    // FR-77.
    expect(summariesOf(eastRoad.scoredFeatures)).toEqual([
      {
        type: "road",
        awards: [],
        garrisonBonuses: [],
        cancelledHostileCount: 0,
      },
    ]);
    expect(summariesOf(bastion.scoredFeatures)).toEqual([
      {
        type: "bastion",
        awards: ["red 6"],
        garrisonBonuses: [],
        cancelledHostileCount: 0,
      },
    ]);
    expect(pointsTotals(bastion.gameState).red).toBe(18);
    // FR-76.
    expect(summariesOf(westRoad.scoredFeatures)).toEqual([
      {
        type: "road",
        awards: [],
        garrisonBonuses: ["red 0,1 bastion #0: 2"],
        cancelledHostileCount: 0,
      },
    ]);
    expect(pointsTotals(westRoad.gameState).red).toBe(20);
    // FR-75.
    expect(enforcerTexts(westRoad.gameState)).toEqual([
      "red 0,1 bastion #0 garrison",
    ]);
  });
});
