import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board, Space } from "./board.js";
import { applyAction } from "./engine.js";
import type { Action } from "./engine.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
} from "./game-state.js";
import { canLayTile } from "./placement.js";
import { createRandomNumberGenerator } from "./random-number-generator.js";
import type { Rotation } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { HostileSegment, Tile } from "./tile.js";

type LaidShape = readonly [
  shapeId: string,
  x: number,
  y: number,
  rotation?: Rotation,
  hostileSegment?: HostileSegment,
];

const STRONGHOLD: HostileSegment = { type: "bastion", index: 0 };

// The gate's road keeps apart the wastelands on its two sides. The hostile side took the bastion
// north of the gate, and the bastion to its west holds Blue's garrison.
//
// - The west wasteland, of 2 tiles, borders both bastions.
// - The east wasteland, on the gate's tile, borders only the hostile side's bastion.
// - The north wasteland, of 2 tiles, borders both bastions.
const TWO_BASTIONS: readonly LaidShape[] = [
  ["wall-gate", 0, 0],
  ["wall", 0, -1, 180, STRONGHOLD],
  ["wall", -1, 0],
  ["wall", -1, -1, 180],
];
const WEST: readonly Space[] = [
  { x: 0, y: 0 },
  { x: -1, y: 0 },
];
const EAST: Space = { x: 0, y: 0 };
const NORTH: readonly Space[] = [
  { x: 0, y: -1 },
  { x: -1, y: -1 },
];
const GARRISON: DeployedEnforcer = {
  ...enforcer("blue", "bastion", { x: -1, y: -1 }),
  isGarrison: true,
};

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function boardWith(laidShapes: readonly LaidShape[]): Board {
  let board = emptyBoard;
  for (const [shapeId, x, y, rotation = 0, hostileSegment] of laidShapes) {
    const tile =
      hostileSegment === undefined
        ? shapeTile(shapeId)
        : { ...shapeTile(shapeId), hostileSegment };
    if (board !== emptyBoard && !canLayTile(board, { x, y }, tile, rotation)) {
      throw new Error(
        `${shapeId} can't be laid at ${String(x)}, ${String(y)}.`,
      );
    }
    board = layTile(board, { x, y }, tile, rotation);
  }
  return board;
}

function enforcer(
  playerId: string,
  type: EnforcerSegment["type"],
  space: Space,
  index = 0,
): DeployedEnforcer {
  return { playerId, segment: { space, type, index } };
}

function rangers(
  playerId: string,
  spaces: readonly Space[],
): DeployedEnforcer[] {
  return spaces.map((space) => enforcer(playerId, "wasteland", space));
}

// Red's turn. Red holds the game's last tile.
function lastTurn(
  laidShapes: readonly LaidShape[],
  deployedEnforcers: readonly DeployedEnforcer[],
  pointsTotals: readonly [red: number, blue: number, green: number],
): GameState {
  return {
    board: boardWith(laidShapes),
    players: ["red", "blue", "green"].map((id, index) => ({
      id,
      enforcerSupply: 2,
      pointsTotal: pointsTotals[index] ?? 0,
      hand: id === "red" ? [shapeTile("open")] : [],
    })),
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

function apply(gameState: GameState, action: Action): GameState {
  const next = applyAction(gameState, action, createRandomNumberGenerator(1));
  if (next === undefined) {
    throw new Error(`The engine rejected ${JSON.stringify(action)}.`);
  }
  return next;
}

function takeLastTurn(gameState: GameState, space: Space): GameState {
  const laid = apply(gameState, {
    type: "lay",
    playerId: "red",
    handIndex: 0,
    space,
    rotation: 0,
  });
  return laid.step.name === "deploy"
    ? apply(laid, { type: "skipDeploy", playerId: "red" })
    : laid;
}

// The last tile joins the north wasteland, and finishes nothing.
function endTwoBastions(
  deployedEnforcers: readonly DeployedEnforcer[],
  pointsTotals: readonly [red: number, blue: number, green: number] = [0, 0, 0],
): GameState {
  return takeLastTurn(lastTurn(TWO_BASTIONS, deployedEnforcers, pointsTotals), {
    x: 0,
    y: -2,
  });
}

function pointsTotalsOf({ players }: GameState): readonly number[] {
  return players.map(({ pointsTotal }) => pointsTotal);
}

function enforcerSuppliesOf({ players }: GameState): readonly number[] {
  return players.map(({ enforcerSupply }) => enforcerSupply);
}

function winnersOf({ step }: GameState): readonly string[] {
  if (step.name !== "ended") {
    throw new Error(`The game is in the ${step.name} step.`);
  }
  return step.winnerIds.toSorted();
}

describe("the end of the game", () => {
  it("comes when the last hand is empty, and rejects every action after", () => {
    const ended = endTwoBastions([]);

    // FR-87.
    expect(ended.step.name).toBe("ended");
    expect(ended.currentPlayerId).toBe("red");
    // FR-87, TD-1.
    const actions: readonly Action[] = [
      {
        type: "lay",
        playerId: "red",
        handIndex: 0,
        space: { x: 1, y: -2 },
        rotation: 0,
      },
      { type: "discard", playerId: "red", handIndex: 0 },
      { type: "skipDeploy", playerId: "red" },
      { type: "skipGarrison", playerId: "red" },
    ];
    expect(
      actions.filter(
        (action) =>
          applyAction(ended, action, createRandomNumberGenerator(1)) !==
          undefined,
      ),
    ).toEqual([]);
  });

  it("returns the enforcers on unfinished features with no points, and keeps garrisons", () => {
    const start = lastTurn(
      [
        ...TWO_BASTIONS,
        ["wall", 1, -1],
        ["road-straight", 0, 1],
        ["outpost", 0, 2],
      ],
      [
        GARRISON,
        enforcer("red", "bastion", { x: 1, y: -1 }),
        enforcer("blue", "outpost", { x: 0, y: 2 }),
        enforcer("green", "bastion", { x: 1, y: -1 }),
      ],
      [4, 1, 3],
    );

    const ended = takeLastTurn(start, { x: 1, y: 0 });

    // FR-75.
    expect(ended.deployedEnforcers).toEqual([GARRISON]);
    // FR-88.
    expect(enforcerSuppliesOf(ended)).toEqual([3, 3, 3]);
    expect(pointsTotalsOf(ended)).toEqual([4, 1, 3]);
    expect(ended.scoredFeatures).toEqual([]);
  });

  it("returns a rider on an unfinished road with no points", () => {
    const start = lastTurn(
      [
        ["open", 0, 0],
        ["road-straight", 1, 0],
      ],
      [enforcer("green", "road", { x: 1, y: 0 })],
      [0, 0, 0],
    );

    const ended = takeLastTurn(start, { x: 2, y: 0 });

    // FR-88.
    expect(ended.deployedEnforcers).toEqual([]);
    expect(enforcerSuppliesOf(ended)).toEqual([2, 2, 3]);
    expect(pointsTotalsOf(ended)).toEqual([0, 0, 0]);
  });
});

describe("final scoring", () => {
  it("counts every finished bastion a wasteland borders, even for two wastelands", () => {
    const ended = endTwoBastions([
      GARRISON,
      ...rangers("red", [{ x: -1, y: 0 }]),
      enforcer("green", "wasteland", EAST, 1),
    ]);

    // FR-89, FR-90: Red gets 3 points for the bastion the hostile side took and 3 for the one with
    // the garrison. Green gets 3 for the bastion the hostile side took, though it counts for Red too.
    expect(pointsTotalsOf(ended)).toEqual([6, 0, 3]);
    // FR-89: the north wasteland has no ranger, so it isn't scored.
    expect(
      ended.scoredFeatures
        .map(({ type, points }) => `${type} ${String(points)}`)
        .toSorted(),
    ).toEqual(["wasteland 3", "wasteland 6"]);
    // FR-69, FR-75.
    expect(enforcerSuppliesOf(ended)).toEqual([3, 2, 3]);
    expect(ended.deployedEnforcers).toEqual([GARRISON]);
  });

  it("scores a wasteland with several rangers once", () => {
    const ended = endTwoBastions([
      ...rangers("red", NORTH),
      ...rangers("green", WEST),
    ]);

    // FR-89.
    expect(pointsTotalsOf(ended)).toEqual([6, 0, 6]);
    expect(ended.scoredFeatures).toHaveLength(2);
    // FR-69.
    expect(enforcerSuppliesOf(ended)).toEqual([4, 2, 4]);
  });
});

describe("the winners", () => {
  it("are chosen after final scoring", () => {
    const ended = endTwoBastions(rangers("red", [{ x: -1, y: 0 }]), [3, 8, 0]);

    // FR-91: Red gets 6 points in final scoring, which takes them from 3 to 9.
    expect(pointsTotalsOf(ended)).toEqual([9, 8, 0]);
    expect(winnersOf(ended)).toEqual(["red"]);
  });

  it("are all the players who share the highest points total", () => {
    // FR-91.
    expect(winnersOf(endTwoBastions([], [5, 2, 5]))).toEqual(["green", "red"]);
  });
});
