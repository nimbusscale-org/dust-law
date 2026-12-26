import { expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { applyAction } from "./engine.js";
import type { Action } from "./engine.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
} from "./game-state.js";
import type { GarrisonChoice } from "./garrison.js";
import { canLayTile } from "./placement.js";
import { createRandomNumberGenerator } from "./random-number-generator.js";
import type { Rotation } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { Tile } from "./tile.js";

const LAID_SPACE = { x: 0, y: 0 };

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

// A tile with a bastion segment on its north and south edges, laid at 0, 0, finishes a bastion of 2
// tiles to the north, and one of 3 tiles to the south.
function boardAroundTwoBastions(): Board {
  const laidShapes: readonly (readonly [string, number, number, Rotation])[] = [
    ["open", 1, 0, 0],
    ["open", 1, -1, 0],
    ["wall", 0, -1, 180],
    ["open", 1, 1, 0],
    ["band", 0, 1, 0],
    ["open", 1, 2, 0],
    ["wall", 0, 2, 0],
  ];
  let board = emptyBoard;
  for (const [shapeId, x, y, rotation] of laidShapes) {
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

function judge(playerId: string, x: number, y: number): DeployedEnforcer {
  return { playerId, segment: { space: { x, y }, type: "bastion", index: 0 } };
}

const RED_NORTH = judge("red", 0, -1);
const RED_SOUTH = judge("red", 0, 1);
const GREEN_SOUTH = judge("green", 0, 2);

// Blue's turn, between Red's and Green's.
function openingState(): GameState {
  const player = {
    enforcerSupply: 5,
    pointsTotal: 0,
    hand: [shapeTile("open"), shapeTile("twin-walls")],
  };
  return {
    board: boardAroundTwoBastions(),
    players: [
      { ...player, id: "red" },
      { ...player, id: "blue" },
      { ...player, id: "green" },
    ],
    deployedEnforcers: [RED_NORTH, RED_SOUTH, GREEN_SOUTH],
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
    tileSupply: 9,
    currentPlayerId: "blue",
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

function goToGarrisonStep(): GameState {
  const laid = apply(openingState(), {
    type: "lay",
    playerId: "blue",
    handIndex: 1,
    space: LAID_SPACE,
    rotation: 0,
  });
  return apply(laid, { type: "skipDeploy", playerId: "blue" });
}

function choicesIn({ step }: GameState): readonly GarrisonChoice[] {
  if (step.name !== "garrison") {
    throw new Error(`The game is in the ${step.name} step.`);
  }
  return step.choices;
}

function onlyJudgeOf(choice: GarrisonChoice | undefined): EnforcerSegment {
  const [segment, ...others] = choice?.enforcerSegments ?? [];
  if (segment === undefined || others.length > 0) {
    throw new Error("The choice doesn't have exactly one judge.");
  }
  return segment;
}

function findNotRejected(
  gameState: GameState,
  actions: readonly Action[],
): readonly Action[] {
  return actions.filter((action) => {
    let numbersTaken = 0;
    const result = applyAction(gameState, action, () => {
      numbersTaken += 1;
      return 0.5;
    });
    return result !== undefined || numbersTaken > 0;
  });
}

it("each player with a judge decides on each finished bastion, one choice at a time", () => {
  const greenAsked = goToGarrisonStep();
  // FR-71, FR-121-2.
  expect(choicesIn(greenAsked).map(({ playerId }) => playerId)).toEqual([
    "green",
    "red",
    "red",
  ]);

  const redAsked = apply(greenAsked, {
    type: "skipGarrison",
    playerId: "green",
  });
  // FR-45: nothing is scored until the last choice is made.
  expect(redAsked).toEqual({
    ...greenAsked,
    step: {
      name: "garrison",
      laidSpace: LAID_SPACE,
      choices: choicesIn(greenAsked).slice(1),
    },
  });

  const [first, second] = choicesIn(redAsked);
  const garrisonSegment = onlyJudgeOf(first);
  const redAskedAgain = apply(redAsked, {
    type: "leaveGarrison",
    playerId: "red",
    segment: garrisonSegment,
  });
  // FR-121-2.
  expect(choicesIn(redAskedAgain)).toEqual([second]);
  expect(redAskedAgain.scoredFeatures).toEqual([]);

  const ended = apply(redAskedAgain, { type: "skipGarrison", playerId: "red" });
  // FR-45, FR-69, FR-75: only the garrison is still on the board after the scoring.
  expect(ended.deployedEnforcers).toEqual([
    { playerId: "red", segment: garrisonSegment, isGarrison: true },
  ]);
  // FR-45: Red gets the north bastion's 4 points, and Red and Green split the south one's 6.
  expect(ended.players.map(({ pointsTotal }) => pointsTotal)).toEqual([
    7, 0, 3,
  ]);
  // FR-51, FR-121: the turn was Blue's, whoever chose last.
  expect(ended.currentPlayerId).toBe("green");
  expect(ended.step).toEqual({ name: "lay" });
});

it("a choice that isn't being asked about is rejected, and takes no random number", () => {
  const greenAsked = goToGarrisonStep();
  const redAsked = apply(greenAsked, {
    type: "skipGarrison",
    playerId: "green",
  });

  // TD-1, TR-3: Green is asked before Red, and Blue has no judge.
  expect(
    findNotRejected(greenAsked, [
      { type: "skipGarrison", playerId: "red" },
      { type: "skipGarrison", playerId: "blue" },
      {
        type: "leaveGarrison",
        playerId: "red",
        segment: onlyJudgeOf(choicesIn(greenAsked)[1]),
      },
      {
        type: "leaveGarrison",
        playerId: "green",
        segment: RED_SOUTH.segment,
      },
      { type: "skipDeploy", playerId: "blue" },
      {
        type: "lay",
        playerId: "blue",
        handIndex: 0,
        space: { x: 2, y: 0 },
        rotation: 0,
      },
      { type: "discard", playerId: "blue", handIndex: 0 },
    ]),
  ).toEqual([]);
  // TD-1, TR-3: Red has a judge in the later bastion, but isn't being asked about it yet.
  expect(
    findNotRejected(redAsked, [
      {
        type: "leaveGarrison",
        playerId: "red",
        segment: onlyJudgeOf(choicesIn(redAsked)[1]),
      },
    ]),
  ).toEqual([]);
});
