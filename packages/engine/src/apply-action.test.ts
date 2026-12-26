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
import { drawTile } from "./tile-generator.js";
import type { HostileSegment, Tile } from "./tile.js";

type LaidShape = readonly [
  shapeId: string,
  x: number,
  y: number,
  rotation?: Rotation,
];

const SEED = 5;
const ROTATIONS: readonly Rotation[] = [0, 90, 180, 270];

// A bastion that a wall turned by 180° at 0, -2 finishes.
const OPEN_WALL: readonly LaidShape[] = [
  ["open", 0, 0],
  ["wall", 0, -1],
];
const FINISHING_SPACE = { x: 0, y: -2 };

function shapeTile(shapeId: string, hostileSegment?: HostileSegment): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return hostileSegment === undefined
    ? shape.tile
    : { ...shape.tile, hostileSegment };
}

function boardWith(laidShapes: readonly LaidShape[]): Board {
  let board = emptyBoard;
  for (const [shapeId, x, y, rotation = 0] of laidShapes) {
    const tile = shapeTile(shapeId);
    if (board !== emptyBoard && !canLayTile(board, { x, y }, tile, rotation)) {
      throw new Error(
        `${shapeId} can't be laid at ${String(x)}, ${String(y)}.`,
      );
    }
    board = layTile(board, { x, y }, tile, rotation);
  }
  return board;
}

// Red's turn, with Blue and Green after.
function gameWith(
  laidShapes: readonly LaidShape[],
  redHand: readonly Tile[],
  changes: Partial<GameState> = {},
): GameState {
  const player = { enforcerSupply: 5, pointsTotal: 0 };
  return {
    board: boardWith(laidShapes),
    players: [
      { ...player, id: "red", hand: redHand },
      { ...player, id: "blue", hand: [shapeTile("open"), shapeTile("wall")] },
      { ...player, id: "green", hand: [shapeTile("open"), shapeTile("wall")] },
    ],
    deployedEnforcers: [],
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
    tileSupply: 12,
    currentPlayerId: "red",
    discards: [],
    step: { name: "lay" },
    ...changes,
  };
}

function bastionAt(x: number, y: number, index = 0): EnforcerSegment {
  return { space: { x, y }, type: "bastion", index };
}

function judge(playerId: string, x: number, y: number): DeployedEnforcer {
  return { playerId, segment: bastionAt(x, y) };
}

function lay(
  handIndex: number,
  space: Space,
  rotation: Rotation = 0,
  playerId = "red",
): Action {
  return { type: "lay", playerId, handIndex, space, rotation };
}

function apply(gameState: GameState, ...actions: readonly Action[]): GameState {
  const generator = createRandomNumberGenerator(SEED);
  let current = gameState;
  for (const action of actions) {
    const next = applyAction(current, action, generator);
    if (next === undefined) {
      throw new Error(`The engine rejected ${JSON.stringify(action)}.`);
    }
    current = next;
  }
  return current;
}

// The actions of the list that the engine doesn't reject, or takes a random number for.
function findNotRejected(
  gameState: GameState,
  actions: readonly Action[],
): readonly Action[] {
  return actions.filter((action) => {
    let numbersTaken = 0;
    const generator = createRandomNumberGenerator(SEED);
    const result = applyAction(gameState, action, () => {
      numbersTaken += 1;
      return generator();
    });
    return result !== undefined || numbersTaken > 0;
  });
}

function playerOf({ players }: GameState, playerId: string) {
  const player = players.find(({ id }) => id === playerId);
  if (player === undefined) {
    throw new Error(`The game has no player ${playerId}.`);
  }
  return player;
}

describe("a turn", () => {
  it("runs its steps in sequence, then starts the next player's turn", () => {
    const stronghold = shapeTile("wall", { type: "bastion", index: 0 });
    const start = gameWith(
      OPEN_WALL,
      [shapeTile("open"), stronghold, shapeTile("outpost")],
      { bountiesInPlay: ["Clean Sweep", "Frontier"] },
    );
    const judgeSegment = bastionAt(0, -2);

    const laid = apply(start, lay(1, FINISHING_SPACE, 180));
    // FR-45: the turn waits for the deploy, and nothing after it has happened.
    expect(laid).toEqual({
      ...start,
      board: layTile(start.board, FINISHING_SPACE, stronghold, 180),
      players: start.players.map((player) =>
        player.id === "red"
          ? { ...player, hand: [shapeTile("open"), shapeTile("outpost")] }
          : player,
      ),
      step: { name: "deploy", laidSpace: FINISHING_SPACE },
    });

    const deployed = apply(laid, {
      type: "deploy",
      playerId: "red",
      segment: judgeSegment,
    });
    // FR-45: the turn waits for the garrison, and nothing after it has happened.
    expect(deployed).toEqual({
      ...laid,
      players: laid.players.map((player) =>
        player.id === "red" ? { ...player, enforcerSupply: 4 } : player,
      ),
      deployedEnforcers: [{ playerId: "red", segment: judgeSegment }],
      step: {
        name: "garrison",
        laidSpace: FINISHING_SPACE,
        choices: [{ playerId: "red", enforcerSegments: [judgeSegment] }],
      },
    });

    const ended = apply(deployed, {
      type: "leaveGarrison",
      playerId: "red",
      segment: judgeSegment,
    });
    // FR-45: the garrison was left before the scoring.
    expect(ended.deployedEnforcers).toEqual([
      { playerId: "red", segment: judgeSegment, isGarrison: true },
    ]);
    // FR-45: Red gets 2 of the bastion's 4 points, then 5 for Clean Sweep, which needs the scoring.
    expect(playerOf(ended, "red").pointsTotal).toBe(7);
    expect(ended.scoredFeatures).toHaveLength(1);
    expect(ended.bountiesInPlay).toEqual(["Frontier"]);
    // FR-45, FR-38: Red draws a tile that suits the board as it is after the lay.
    expect(playerOf(ended, "red").hand).toEqual([
      shapeTile("open"),
      shapeTile("outpost"),
      drawTile(laid.board, createRandomNumberGenerator(SEED)),
    ]);
    expect(ended.tileSupply).toBe(11);
    // FR-51, FR-121.
    expect(ended.currentPlayerId).toBe("blue");
    expect(ended.step).toEqual({ name: "lay" });
  });

  it("draws nothing once the tile supply is zero", () => {
    const start = gameWith([["open", 0, 0]], [shapeTile("open")], {
      tileSupply: 0,
    });

    const ended = apply(start, lay(0, { x: 1, y: 0 }), {
      type: "skipDeploy",
      playerId: "red",
    });

    // FR-45, FR-38.
    expect(ended.tileSupply).toBe(0);
    expect(playerOf(ended, "red").hand).toEqual([]);
    // FR-51.
    expect(ended.currentPlayerId).toBe("blue");
  });
});

describe("the lay step", () => {
  it("takes any tile in the hand, in each rotation and space the rules allow, and no other", () => {
    const hand = [
      shapeTile("wall-road"),
      shapeTile("outpost"),
      shapeTile("corner"),
    ];
    const start = gameWith([...OPEN_WALL, ["road-straight", 1, 0]], hand);
    const { board } = start;
    const numbers = [-3, -2, -1, 0, 1, 2, 3];
    const spaces = numbers.flatMap((x) => numbers.map((y) => ({ x, y })));

    hand.forEach((tile, handIndex) => {
      for (const rotation of ROTATIONS) {
        const allowed = spaces.filter((space) =>
          canLayTile(board, space, tile, rotation),
        );
        const taken = spaces.filter(
          (space) =>
            applyAction(
              start,
              lay(handIndex, space, rotation),
              createRandomNumberGenerator(SEED),
            ) !== undefined,
        );
        // FR-40.
        expect(taken).toEqual(allowed);
        for (const space of taken) {
          // FR-40: the tile is laid as it was rotated.
          expect(apply(start, lay(handIndex, space, rotation)).board).toEqual(
            layTile(board, space, tile, rotation),
          );
        }
      }
    });
  });

  it("rejects any other action, and takes no random number for it", () => {
    const start = gameWith(OPEN_WALL, [shapeTile("open"), shapeTile("wall")]);
    const side = { x: 1, y: 0 };

    // TD-1, TR-3.
    expect(
      findNotRejected(start, [
        lay(0, side, 0, "blue"),
        lay(0, side, 0, "nobody"),
        lay(2, side),
        lay(-1, side),
        lay(0, { x: 0, y: 0 }),
        lay(0, { x: 5, y: 5 }),
        // The bastion edge there can't touch wasteland.
        lay(0, FINISHING_SPACE),
        { type: "discard", playerId: "red", handIndex: 0 },
        { type: "deploy", playerId: "red", segment: bastionAt(0, -1) },
        { type: "skipDeploy", playerId: "red" },
        { type: "leaveGarrison", playerId: "red", segment: bastionAt(0, -1) },
        { type: "skipGarrison", playerId: "red" },
      ]),
    ).toEqual([]);
  });
});

describe("the deploy step", () => {
  it("rejects a choice the rules don't allow, and takes no random number for it", () => {
    const start = gameWith(OPEN_WALL, [shapeTile("wall"), shapeTile("open")], {
      deployedEnforcers: [judge("blue", 0, -1)],
    });
    const laid = apply(start, lay(0, FINISHING_SPACE, 180));
    const wasteland = {
      space: FINISHING_SPACE,
      type: "wasteland",
      index: 0,
    } as const;

    // TD-1, TR-3.
    expect(
      findNotRejected(laid, [
        // Blue's judge is in the bastion.
        { type: "deploy", playerId: "red", segment: bastionAt(0, -2) },
        // This segment is on another tile.
        {
          type: "deploy",
          playerId: "red",
          segment: { ...wasteland, space: { x: 0, y: 0 } },
        },
        { type: "deploy", playerId: "blue", segment: wasteland },
        { type: "skipDeploy", playerId: "blue" },
        lay(0, { x: 1, y: 0 }),
        { type: "discard", playerId: "red", handIndex: 0 },
        { type: "skipGarrison", playerId: "red" },
      ]),
    ).toEqual([]);
    // FR-53.
    expect(
      apply(laid, { type: "deploy", playerId: "red", segment: wasteland })
        .deployedEnforcers,
    ).toContainEqual({ playerId: "red", segment: wasteland });
  });

  it("is skipped when the laid tile has no segment to deploy on", () => {
    const start = gameWith(OPEN_WALL, [shapeTile("full")], {
      deployedEnforcers: [judge("blue", 0, -1)],
    });

    const ended = apply(start, lay(0, FINISHING_SPACE));

    // FR-110-1.
    expect(ended.currentPlayerId).toBe("blue");
    expect(ended.step).toEqual({ name: "lay" });
    expect(playerOf(ended, "red").hand).toHaveLength(1);
  });

  it("is skipped when the player's enforcer supply is empty", () => {
    const start = gameWith(OPEN_WALL, [shapeTile("open")]);
    const noEnforcers = {
      ...start,
      players: start.players.map((player) => ({
        ...player,
        enforcerSupply: 0,
      })),
    };

    const ended = apply(noEnforcers, lay(0, { x: 1, y: 0 }));

    // FR-54.
    expect(ended.currentPlayerId).toBe("blue");
    expect(ended.step).toEqual({ name: "lay" });
  });
});
