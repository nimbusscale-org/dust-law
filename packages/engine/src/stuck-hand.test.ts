import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { applyAction } from "./engine.js";
import type { Action } from "./engine.js";
import type { DeployedEnforcer, GameState } from "./game-state.js";
import { createRandomNumberGenerator } from "./random-number-generator.js";
import { shapeCatalog } from "./shape-catalog.js";
import { drawTile } from "./tile-generator.js";
import type { Tile } from "./tile.js";

const SEED = 3;

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

const OPEN = shapeTile("open");
const ROAD = shapeTile("road-straight");
const OUTPOST = shapeTile("outpost");
const WALL = shapeTile("wall");

// Each empty space here borders a bastion edge, so a tile with no bastion edge fits nowhere.
const BASTION_BOARD: Board = layTile(
  emptyBoard,
  { x: 0, y: 0 },
  shapeTile("full"),
  0,
);
const BLUE_JUDGE: DeployedEnforcer = {
  playerId: "blue",
  segment: { space: { x: 0, y: 0 }, type: "bastion", index: 0 },
};

interface Hands {
  readonly red: readonly Tile[];
  readonly blue: readonly Tile[];
}

// Red's turn.
function stuckState(
  { red, blue }: Hands,
  changes: Partial<GameState> = {},
): GameState {
  const player = { enforcerSupply: 0, pointsTotal: 0 };
  return {
    board: BASTION_BOARD,
    players: [
      { ...player, id: "red", hand: red },
      { ...player, id: "blue", hand: blue },
    ],
    deployedEnforcers: [BLUE_JUDGE],
    scoredFeatures: [],
    // Red would claim this in a bounty step, since their enforcer supply is empty.
    bountiesInPlay: ["All Hands"],
    bountyClaims: [],
    tileSupply: 8,
    currentPlayerId: "red",
    discards: [],
    step: { name: "discard" },
    ...changes,
  };
}

function discard(handIndex: number, playerId = "red"): Action {
  return { type: "discard", playerId, handIndex };
}

function apply(gameState: GameState, action: Action): GameState {
  const next = applyAction(
    gameState,
    action,
    createRandomNumberGenerator(SEED),
  );
  if (next === undefined) {
    throw new Error(`The engine rejected ${JSON.stringify(action)}.`);
  }
  return next;
}

function handsOf({ players }: GameState): readonly (readonly Tile[])[] {
  return players.map(({ hand }) => hand);
}

describe("a discard", () => {
  it("draws a replacement and ends the turn, with nothing else changed", () => {
    const start = stuckState({ red: [OPEN, ROAD, OUTPOST], blue: [WALL] });

    const ended = apply(start, discard(1));

    // FR-47, FR-49.
    expect(handsOf(ended)).toEqual([
      [
        OPEN,
        OUTPOST,
        drawTile(BASTION_BOARD, createRandomNumberGenerator(SEED)),
      ],
      [WALL],
    ]);
    // FR-38.
    expect(ended.tileSupply).toBe(7);
    // FR-48.
    expect(ended.discards).toEqual([{ playerId: "red", tile: ROAD }]);
    // FR-50.
    expect(ended.board).toEqual(start.board);
    expect(ended.deployedEnforcers).toEqual(start.deployedEnforcers);
    // FR-47: the discard takes the place of the bounty step too.
    expect(ended.bountyClaims).toEqual([]);
    expect(ended.players.map(({ pointsTotal }) => pointsTotal)).toEqual([0, 0]);
    // FR-50, FR-51.
    expect(ended.currentPlayerId).toBe("blue");
    expect(ended.step).toEqual({ name: "lay" });
  });

  it("draws nothing when the tile supply is zero", () => {
    const start = stuckState(
      { red: [OPEN, ROAD], blue: [WALL] },
      { tileSupply: 0 },
    );

    const ended = apply(start, discard(0));

    // FR-49.
    expect(handsOf(ended)).toEqual([[ROAD], [WALL]]);
    expect(ended.tileSupply).toBe(0);
    // FR-50, FR-51.
    expect(ended.currentPlayerId).toBe("blue");
  });

  it("adds to the earlier discards when the next hand is stuck too", () => {
    const start = stuckState({ red: [OPEN], blue: [OUTPOST, ROAD] });

    const blueStuck = apply(start, discard(0));
    // FR-47.
    expect(blueStuck.step).toEqual({ name: "discard" });

    // FR-48.
    expect(apply(blueStuck, discard(1, "blue")).discards).toEqual([
      { playerId: "red", tile: OPEN },
      { playerId: "blue", tile: ROAD },
    ]);
  });

  it("ends the game when it empties the last hand", () => {
    const start = stuckState({ red: [OPEN], blue: [] }, { tileSupply: 0 });

    const ended = apply(start, discard(0));

    // FR-87.
    expect(ended.step).toMatchObject({ name: "ended" });
    // FR-88.
    expect(ended.deployedEnforcers).toEqual([]);
    expect(ended.players.map(({ enforcerSupply }) => enforcerSupply)).toEqual([
      0, 1,
    ]);
  });
});

it("a hand that a lay leaves stuck has its player discard", () => {
  const start = stuckState(
    { red: [shapeTile("full")], blue: [OPEN, ROAD] },
    { step: { name: "lay" } },
  );

  const ended = apply(start, {
    type: "lay",
    playerId: "red",
    handIndex: 0,
    space: { x: 1, y: 0 },
    rotation: 0,
  });

  // FR-47.
  expect(ended.currentPlayerId).toBe("blue");
  expect(ended.step).toEqual({ name: "discard" });
});

it("any other action is rejected while the hand is stuck, and takes no random number", () => {
  const start = stuckState({ red: [OPEN, ROAD], blue: [WALL] });
  let numbersTaken = 0;
  const countNumbers = (): number => {
    numbersTaken += 1;
    return 0.5;
  };
  const actions: readonly Action[] = [
    discard(2),
    discard(-1),
    discard(0, "blue"),
    {
      type: "lay",
      playerId: "red",
      handIndex: 0,
      space: { x: 1, y: 0 },
      rotation: 0,
    },
    { type: "skipDeploy", playerId: "red" },
    { type: "skipGarrison", playerId: "red" },
  ];

  // TD-1.
  expect(
    actions.filter(
      (action) => applyAction(start, action, countNumbers) !== undefined,
    ),
  ).toEqual([]);
  // TR-3.
  expect(numbersTaken).toBe(0);
});
