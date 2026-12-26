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

type LaidShape = readonly [
  shapeId: string,
  x: number,
  y: number,
  rotation?: Rotation,
];

const LAID_SPACE = { x: 0, y: 0 };

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function layShapes(laidShapes: readonly LaidShape[]): Board {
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

// Blue's turn, between Red's and Green's.
function gameWith(
  laidShapes: readonly LaidShape[],
  handShapeId: string,
  deployedEnforcers: readonly DeployedEnforcer[],
): GameState {
  const player = {
    enforcerSupply: 5,
    pointsTotal: 0,
    hand: [shapeTile("open"), shapeTile(handShapeId)],
  };
  return {
    board: layShapes(laidShapes),
    players: [
      { ...player, id: "red" },
      { ...player, id: "blue" },
      { ...player, id: "green" },
    ],
    deployedEnforcers,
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

function layLastTile(gameState: GameState): GameState {
  return apply(gameState, {
    type: "lay",
    playerId: "blue",
    handIndex: 1,
    space: LAID_SPACE,
    rotation: 0,
  });
}

function choicesIn({ step }: GameState): readonly GarrisonChoice[] {
  return step.name === "garrison" ? step.choices : [];
}

function outpost(x: number, y: number): EnforcerSegment {
  return { space: { x, y }, type: "outpost", index: 0 };
}

function playerNumbers(
  { players }: GameState,
  field: "pointsTotal" | "enforcerSupply",
): Record<string, number> {
  return Object.fromEntries(
    players.map((player) => [player.id, player[field]]),
  );
}

const RED_WARDEN = outpost(-1, 0);
const GREEN_WARDEN = outpost(1, 0);
const RED_JUDGE: EnforcerSegment = {
  space: { x: 0, y: -1 },
  type: "bastion",
  index: 0,
};

// The tile at 0, 0 finishes the bastion to its north, worth 4 points, the outposts to its west and
// east, worth 7 each, and the road between the outposts, worth 1.
function goToGarrisonStep(): GameState {
  const surrounding: readonly LaidShape[] = [
    ["wall", 0, -1, 180],
    ["open", -1, -1],
    ["open", -2, -1],
    ["open", -2, 0],
    ["open", -2, 1],
    ["open", -1, 1],
    ["open", 0, 1],
    ["open", 1, 1],
    ["open", 2, 1],
    ["open", 2, 0],
    ["open", 2, -1],
    ["open", 1, -1],
    ["outpost", -1, 0],
    ["outpost", 1, 0],
  ];
  const laid = layLastTile(
    gameWith(surrounding, "wall-road", [
      { playerId: "red", segment: RED_JUDGE },
      { playerId: "red", segment: RED_WARDEN },
      { playerId: "green", segment: GREEN_WARDEN },
    ]),
  );
  return apply(laid, { type: "skipDeploy", playerId: "blue" });
}

it("each player decides on every finished bastion and outpost before the next is asked", () => {
  const greenAsked = goToGarrisonStep();
  const choices = choicesIn(greenAsked);

  // FR-71, FR-121-2.
  expect(choices.map(({ playerId }) => playerId)).toEqual([
    "green",
    "red",
    "red",
  ]);
  // FR-121-1.
  expect(choices[0]?.enforcerSegments).toEqual([GREEN_WARDEN]);
  // FR-70, FR-121-1: one player's own choices can be in any sequence.
  expect(choices.slice(1)).toEqual(
    expect.arrayContaining([
      { playerId: "red", enforcerSegments: [RED_JUDGE] },
      { playerId: "red", enforcerSegments: [RED_WARDEN] },
    ]),
  );
  // FR-121-1: nothing is scored before the choices are made.
  expect(greenAsked.scoredFeatures).toEqual([]);
  // FR-121-1: Green can't leave Red's warden.
  expect(
    applyAction(
      greenAsked,
      { type: "leaveGarrison", playerId: "green", segment: RED_WARDEN },
      createRandomNumberGenerator(1),
    ),
  ).toBeUndefined();
});

it("a garrison on an outpost wins it, stays, and gets one bonus for a road the same tile finished", () => {
  let current = apply(goToGarrisonStep(), {
    type: "leaveGarrison",
    playerId: "green",
    segment: GREEN_WARDEN,
  });
  for (let choice = 0; choice < 2; choice += 1) {
    const isAskedOnOutpost =
      choicesIn(current)[0]?.enforcerSegments[0]?.type === "outpost";
    current = apply(
      current,
      isAskedOnOutpost
        ? { type: "leaveGarrison", playerId: "red", segment: RED_WARDEN }
        : { type: "skipGarrison", playerId: "red" },
    );
  }

  // FR-121-1, FR-75: both wardens stay, and the judge goes back.
  expect(current.deployedEnforcers).toEqual([
    { playerId: "red", segment: RED_WARDEN, isGarrison: true },
    { playerId: "green", segment: GREEN_WARDEN, isGarrison: true },
  ]);
  expect(playerNumbers(current, "enforcerSupply")).toEqual({
    red: 6,
    blue: 5,
    green: 5,
  });
  // FR-121-3.
  expect(
    current.scoredFeatures
      .filter(({ type }) => type === "outpost")
      .flatMap(({ awards }) => awards),
  ).toEqual(
    expect.arrayContaining([
      { playerId: "red", points: 7 },
      { playerId: "green", points: 7 },
    ]),
  );
  // FR-121-4, FR-121-5: the road pays each garrison once, in its own scoring.
  const bonuses = current.scoredFeatures.flatMap(({ type, garrisonBonuses }) =>
    garrisonBonuses.map((bonus) => ({ type, ...bonus })),
  );
  expect(bonuses).toHaveLength(2);
  expect(bonuses).toEqual(
    expect.arrayContaining([
      {
        type: "road",
        playerId: "red",
        garrisonSegment: RED_WARDEN,
        points: 2,
      },
      {
        type: "road",
        playerId: "green",
        garrisonSegment: GREEN_WARDEN,
        points: 2,
      },
    ]),
  );
  // FR-121-3, FR-121-4: Red gets 4 for the bastion, 7 for the outpost and 2 for the road.
  expect(playerNumbers(current, "pointsTotal")).toEqual({
    red: 13,
    blue: 0,
    green: 9,
  });
});

it.each([
  { choice: "leave", isLeft: true, supply: 4 },
  { choice: "take back", isLeft: false, supply: 5 },
])(
  "a player can $choice a warden deployed on an outpost their tile finished",
  ({ isLeft, supply }) => {
    const middle = outpost(0, 0);
    const deployed = apply(
      layLastTile(
        gameWith(
          [
            ["open", -1, -1],
            ["open", 0, -1],
            ["open", 1, -1],
            ["open", 1, 0],
            ["open", 1, 1],
            ["open", 0, 1],
            ["open", -1, 1],
            ["open", -1, 0],
          ],
          "outpost",
          [],
        ),
      ),
      { type: "deploy", playerId: "blue", segment: middle },
    );
    // FR-121-1.
    expect(choicesIn(deployed)).toEqual([
      { playerId: "blue", enforcerSegments: [middle] },
    ]);

    const after = apply(
      deployed,
      isLeft
        ? { type: "leaveGarrison", playerId: "blue", segment: middle }
        : { type: "skipGarrison", playerId: "blue" },
    );
    // FR-121-1, FR-69, FR-75.
    expect(after.deployedEnforcers).toEqual(
      isLeft ? [{ playerId: "blue", segment: middle, isGarrison: true }] : [],
    );
    expect(playerNumbers(after, "enforcerSupply").blue).toBe(supply);
    // FR-121-3: the outpost is worth 9 points either way.
    expect(playerNumbers(after, "pointsTotal").blue).toBe(9);
  },
);
