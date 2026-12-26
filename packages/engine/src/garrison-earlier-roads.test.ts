import { expect, it } from "vitest";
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
import type { ScoredFeature } from "./score.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { HostileSegment, Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
  readonly rotation?: Rotation;
  readonly hostileSegment?: HostileSegment;
}

const PLAYER_IDS = ["red", "blue", "green"];

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function layShapes(laidShapes: readonly LaidShape[]): Board {
  let board = emptyBoard;
  for (const { shapeId, at, rotation = 0, hostileSegment } of laidShapes) {
    const space: Space = { x: at[0], y: at[1] };
    const tile =
      hostileSegment === undefined
        ? shapeTile(shapeId)
        : { ...shapeTile(shapeId), hostileSegment };
    if (board !== emptyBoard && !canLayTile(board, space, tile, rotation)) {
      throw new Error(`${shapeId} can't be laid at ${at.join(", ")}.`);
    }
    board = layTile(board, space, tile, rotation);
  }
  return board;
}

// Each player holds their one tile to lay, from their first turn. Red also holds the fourth turn's
// tile. The open tile left in each hand keeps the game from ending.
function gameWith(
  laidShapes: readonly LaidShape[],
  deployedEnforcers: readonly DeployedEnforcer[],
  layings: readonly LaidShape[],
): GameState {
  return {
    board: layShapes(laidShapes),
    players: PLAYER_IDS.map((id, playerIndex) => ({
      id,
      enforcerSupply: 5,
      pointsTotal: 0,
      hand: [
        ...layings
          .filter((laying, turn) => turn % PLAYER_IDS.length === playerIndex)
          .map(({ shapeId }) => shapeTile(shapeId)),
        shapeTile("open"),
      ],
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

// Lays the first tile in the current player's hand, deploys no one, and has Red leave a garrison
// wherever they're asked, and no one else.
function playTurn(
  gameState: GameState,
  { at, rotation = 0 }: LaidShape,
  redSegment: EnforcerSegment,
): GameState {
  const playerId = gameState.currentPlayerId;
  let current = apply(gameState, {
    type: "lay",
    playerId,
    handIndex: 0,
    space: { x: at[0], y: at[1] },
    rotation,
  });
  if (current.step.name === "deploy") {
    current = apply(current, { type: "skipDeploy", playerId });
  }
  while (current.step.name === "garrison") {
    const askedId = current.step.choices[0]?.playerId ?? "";
    current = apply(
      current,
      askedId === "red"
        ? { type: "leaveGarrison", playerId: askedId, segment: redSegment }
        : { type: "skipGarrison", playerId: askedId },
    );
  }
  return current;
}

interface PlayedTurn {
  readonly after: GameState;
  readonly scoredFeatures: readonly ScoredFeature[];
}

function playTurns(
  opening: GameState,
  layings: readonly LaidShape[],
  redSegment: EnforcerSegment,
): readonly PlayedTurn[] {
  const turns: PlayedTurn[] = [];
  let current = opening;
  for (const laying of layings) {
    const after = playTurn(current, laying, redSegment);
    turns.push({
      after,
      scoredFeatures: after.scoredFeatures.slice(current.scoredFeatures.length),
    });
    current = after;
  }
  return turns;
}

function pointsPerTurn(
  turns: readonly PlayedTurn[],
): readonly (readonly number[])[] {
  return turns.map(({ after }) =>
    after.players.map(({ pointsTotal }) => pointsTotal),
  );
}

// Each turn's garrison bonuses, each with the type of the scored feature that holds it.
function bonusesPerTurn(turns: readonly PlayedTurn[]) {
  return turns.map(({ scoredFeatures }) =>
    scoredFeatures.flatMap(({ type, garrisonBonuses }) =>
      garrisonBonuses.map((bonus) => ({ type, ...bonus })),
    ),
  );
}

it("a garrison left in a bastion is paid once for each road scored in an earlier turn", () => {
  const redJudge: EnforcerSegment = {
    space: { x: 0, y: -1 },
    type: "bastion",
    index: 0,
  };
  // The bastion runs from 0, -1 to 0, 2, with a road out of each side of its two middle tiles. The
  // two roads to the west are one road, which loops back to the bastion.
  const laidShapes: readonly LaidShape[] = [
    { shapeId: "wall", at: [0, -1], rotation: 180 },
    {
      shapeId: "gatehouse",
      at: [0, 0],
      hostileSegment: { type: "road", index: 1 },
    },
    { shapeId: "gatehouse", at: [0, 1] },
    {
      shapeId: "road-bend",
      at: [-1, 0],
      rotation: 90,
      hostileSegment: { type: "road", index: 0 },
    },
  ];
  const layings: readonly LaidShape[] = [
    // Finishes the road east of 0, 0.
    { shapeId: "wall-gate", at: [1, 0], rotation: 90 },
    // Finishes the road that loops back, which the hostile side wins.
    { shapeId: "road-bend", at: [-1, 1] },
    // Finishes the bastion. The road east of 0, 1 is still open.
    { shapeId: "wall", at: [0, 2] },
    // Finishes the road east of 0, 1.
    { shapeId: "wall-gate", at: [1, 1], rotation: 90 },
  ];
  const opening = gameWith(
    laidShapes,
    [
      { playerId: "red", segment: redJudge },
      {
        playerId: "blue",
        segment: { space: { x: 0, y: 1 }, type: "bastion", index: 0 },
      },
      {
        playerId: "blue",
        segment: { space: { x: -1, y: 0 }, type: "road", index: 0 },
      },
    ],
    layings,
  );
  const turns = playTurns(opening, layings, redJudge);
  const bonus = { playerId: "red", garrisonSegment: redJudge, points: 2 };

  // FR-59: each turn scores what its tile finished.
  expect(
    turns.map(({ scoredFeatures }) => scoredFeatures.map(({ type }) => type)),
  ).toEqual([["road"], ["road"], ["bastion"], ["road"]]);
  // FR-121-4, FR-121-5: the road that loops back is paid once, and so is the one scored later.
  expect(bonusesPerTurn(turns)).toEqual([
    [],
    [],
    [
      { type: "bastion", ...bonus },
      { type: "bastion", ...bonus },
    ],
    [{ type: "road", ...bonus }],
  ]);
  // FR-121-5: Red and Blue split the bastion's 8 points, and Blue left no garrison.
  expect(pointsPerTurn(turns)).toEqual([
    [0, 0, 0],
    [0, 0, 0],
    [8, 4, 0],
    [10, 4, 0],
  ]);
  // FR-121-5: the roads scored earlier keep the results they had.
  expect(turns[3]?.after.scoredFeatures.slice(0, 2)).toEqual(
    turns[1]?.after.scoredFeatures,
  );
});

it("a garrison left on an outpost is paid once for each road scored in an earlier turn", () => {
  const redWarden: EnforcerSegment = {
    space: { x: 0, y: 0 },
    type: "outpost",
    index: 0,
  };
  // A road leaves the outpost to the south and loops back to it from the west. Another leaves it to
  // the east.
  const laidShapes: readonly LaidShape[] = [
    { shapeId: "outpost", at: [0, 0] },
    { shapeId: "road-bend", at: [-1, 0], rotation: 90 },
    { shapeId: "road-bend", at: [0, 1], rotation: 270 },
    { shapeId: "road-straight", at: [1, 0], rotation: 90 },
    { shapeId: "open", at: [-1, -1] },
    { shapeId: "open", at: [1, -1] },
    { shapeId: "open", at: [1, -2] },
    { shapeId: "wall", at: [0, -2], rotation: 180 },
  ];
  const layings: readonly LaidShape[] = [
    // Finishes a road from the outpost to the bastion on the same tile.
    { shapeId: "wall-gate", at: [0, -1] },
    // Finishes the road that loops back.
    { shapeId: "road-bend", at: [-1, 1] },
    // Finishes the outpost, and touches it only at a corner.
    { shapeId: "open", at: [1, 1] },
    // Finishes the road to the east.
    { shapeId: "wall-gate", at: [2, 0], rotation: 90 },
  ];
  const turns = playTurns(
    gameWith(laidShapes, [{ playerId: "red", segment: redWarden }], layings),
    layings,
    redWarden,
  );
  const bonus = { playerId: "red", garrisonSegment: redWarden, points: 2 };

  // FR-59: each turn scores what its tile finished.
  expect(
    turns.map(({ scoredFeatures }) =>
      scoredFeatures.map(({ type }) => type).sort(),
    ),
  ).toEqual([["bastion", "road"], ["road"], ["outpost"], ["road"]]);
  // FR-121-4, FR-121-5.
  expect(bonusesPerTurn(turns)).toEqual([
    [],
    [],
    [
      { type: "outpost", ...bonus },
      { type: "outpost", ...bonus },
    ],
    [{ type: "road", ...bonus }],
  ]);
  // FR-121-3, FR-121-5: the outpost itself is worth 8 points.
  expect(pointsPerTurn(turns)).toEqual([
    [0, 0, 0],
    [0, 0, 0],
    [12, 0, 0],
    [14, 0, 0],
  ]);
});
