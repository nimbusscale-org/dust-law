import { emptyBoard, layTile } from "./board.js";
import type { Board, Space } from "./board.js";
import { BOUNTIES } from "./bounty.js";
import { deployEnforcer } from "./deploy.js";
import { isSameSegment } from "./feature.js";
import type { EnforcerSegment, GameState, GameStep } from "./game-state.js";
import { leaveGarrison } from "./garrison.js";
import { drawIntoHand, takeFromHand } from "./hand.js";
import { canLayTile } from "./placement.js";
import { createRandomNumberGenerator } from "./random-number-generator.js";
import type { RandomNumberGenerator } from "./random-number-generator.js";
import { pickSeveral } from "./random-pick.js";
import type { Rotation } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";
import {
  askGarrisonChoices,
  drawAndEndTurn,
  startDeployStep,
  startGarrisonStep,
  startTurn,
} from "./turn.js";

const START_SHAPE_ID = "open";
const ENFORCERS_PER_PLAYER = 7;
const BOUNTIES_PER_GAME = 3;
const STARTING_HAND_SIZE = 3;

export interface GameSetup {
  readonly playerIds: readonly string[];
  readonly tilesPerPlayer: number;
}

interface LayAction {
  readonly type: "lay";
  readonly playerId: string;
  // The tile's place in the player's hand, from 0.
  readonly handIndex: number;
  readonly space: Space;
  readonly rotation: Rotation;
}

interface DiscardAction {
  readonly type: "discard";
  readonly playerId: string;
  // The tile's place in the player's hand, from 0.
  readonly handIndex: number;
}

export type Action =
  | LayAction
  | DiscardAction
  | {
      readonly type: "deploy";
      readonly playerId: string;
      readonly segment: EnforcerSegment;
    }
  | { readonly type: "skipDeploy"; readonly playerId: string }
  | {
      readonly type: "leaveGarrison";
      readonly playerId: string;
      readonly segment: EnforcerSegment;
    }
  | { readonly type: "skipGarrison"; readonly playerId: string };

export interface GameRecord {
  readonly gameSetup: GameSetup;
  // A whole number.
  readonly seed: number;
  readonly actions: readonly Action[];
}

export interface ReplayedGame {
  readonly gameState: GameState;
  // As it stands after the last action, so it gives the draws of the next one.
  readonly randomNumberGenerator: RandomNumberGenerator;
}

type StepNamed<Name extends GameStep["name"]> = Extract<
  GameStep,
  { readonly name: Name }
>;

// Meets FR-15.
function layStartTile(): Board {
  const shape = shapeCatalog.shapes.find(({ id }) => id === START_SHAPE_ID);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape "${START_SHAPE_ID}".`);
  }
  return layTile(emptyBoard, { x: 0, y: 0 }, shape.tile, 0);
}

function drawStartingHands(
  gameState: GameState,
  randomNumberGenerator: RandomNumberGenerator,
): GameState {
  let drawn = gameState;
  for (const { id } of gameState.players) {
    for (let count = 0; count < STARTING_HAND_SIZE; count += 1) {
      drawn = drawIntoHand(drawn, id, randomNumberGenerator);
    }
  }
  return drawn;
}

export function startGame(
  { playerIds, tilesPerPlayer }: GameSetup,
  randomNumberGenerator: RandomNumberGenerator,
): GameState {
  // FR-21.
  const turnOrder = pickSeveral(
    playerIds,
    playerIds.length,
    randomNumberGenerator,
  );
  const [firstPlayerId] = turnOrder;
  if (firstPlayerId === undefined) {
    throw new Error("The game setup has no players.");
  }
  const bountiesInPlay = pickSeveral(
    BOUNTIES,
    BOUNTIES_PER_GAME,
    randomNumberGenerator,
  ).map(({ name }) => name);
  const undealt: GameState = {
    board: layStartTile(),
    players: turnOrder.map((id) => ({
      id,
      enforcerSupply: ENFORCERS_PER_PLAYER,
      pointsTotal: 0,
      hand: [],
    })),
    deployedEnforcers: [],
    scoredFeatures: [],
    bountiesInPlay,
    bountyClaims: [],
    // FR-14.
    tileSupply: tilesPerPlayer * playerIds.length,
    currentPlayerId: firstPlayerId,
    discards: [],
    step: { name: "lay" },
  };
  return startTurn(
    drawStartingHands(undealt, randomNumberGenerator),
    firstPlayerId,
  );
}

// Meets FR-40.
function applyLay(
  gameState: GameState,
  { playerId, handIndex, space, rotation }: LayAction,
  randomNumberGenerator: RandomNumberGenerator,
): GameState | undefined {
  const taken = takeFromHand(gameState, playerId, handIndex);
  if (
    taken === undefined ||
    !canLayTile(gameState.board, space, taken.tile, rotation)
  ) {
    return undefined;
  }
  const board = layTile(gameState.board, space, taken.tile, rotation);
  return startDeployStep(
    { ...taken.gameState, board },
    space,
    randomNumberGenerator,
  );
}

// Meets FR-47 and FR-50.
function applyDiscard(
  gameState: GameState,
  { playerId, handIndex }: DiscardAction,
  randomNumberGenerator: RandomNumberGenerator,
): GameState | undefined {
  const taken = takeFromHand(gameState, playerId, handIndex);
  return (
    taken &&
    drawAndEndTurn(
      {
        ...taken.gameState,
        discards: [...gameState.discards, { playerId, tile: taken.tile }],
      },
      randomNumberGenerator,
    )
  );
}

function applyDeployChoice(
  gameState: GameState,
  { laidSpace }: StepNamed<"deploy">,
  action: Action,
  randomNumberGenerator: RandomNumberGenerator,
): GameState | undefined {
  if (action.type === "skipDeploy") {
    return startGarrisonStep(gameState, laidSpace, randomNumberGenerator);
  }
  if (action.type !== "deploy") {
    return undefined;
  }
  const { playerId, segment } = action;
  const deployed = deployEnforcer(gameState, { playerId, laidSpace, segment });
  return (
    deployed && startGarrisonStep(deployed, laidSpace, randomNumberGenerator)
  );
}

function applyGarrisonChoice(
  gameState: GameState,
  { laidSpace, choices }: StepNamed<"garrison">,
  action: Action,
  randomNumberGenerator: RandomNumberGenerator,
): GameState | undefined {
  const [askedChoice, ...laterChoices] = choices;
  if (action.type === "skipGarrison") {
    return askGarrisonChoices(
      gameState,
      laidSpace,
      laterChoices,
      randomNumberGenerator,
    );
  }
  if (action.type !== "leaveGarrison") {
    return undefined;
  }
  const { playerId, segment } = action;
  // The player can have an enforcer in a later choice too, but they aren't being asked about it.
  const isAskedAbout = askedChoice?.enforcerSegments.some((enforcerSegment) =>
    isSameSegment(enforcerSegment, segment),
  );
  const left =
    isAskedAbout === true
      ? leaveGarrison(gameState, { playerId, laidSpace, segment })
      : undefined;
  return (
    left &&
    askGarrisonChoices(left, laidSpace, laterChoices, randomNumberGenerator)
  );
}

// The player the game waits for. Once the game has ended, the player who took the last turn.
export function askedPlayerId({
  step,
  currentPlayerId,
}: Pick<GameState, "step" | "currentPlayerId">): string {
  return step.name === "garrison"
    ? (step.choices[0]?.playerId ?? currentPlayerId)
    : currentPlayerId;
}

// Meets TD-1. A rejected action gives undefined, and takes no number from the random number
// generator. It isn't in the action log, so a replay would otherwise draw different tiles (TR-3).
export function applyAction(
  gameState: GameState,
  action: Action,
  randomNumberGenerator: RandomNumberGenerator,
): GameState | undefined {
  const { step } = gameState;
  if (action.playerId !== askedPlayerId(gameState)) {
    return undefined;
  }
  switch (step.name) {
    case "lay":
      return action.type === "lay"
        ? applyLay(gameState, action, randomNumberGenerator)
        : undefined;
    case "discard":
      return action.type === "discard"
        ? applyDiscard(gameState, action, randomNumberGenerator)
        : undefined;
    case "deploy":
      return applyDeployChoice(gameState, step, action, randomNumberGenerator);
    case "garrison":
      return applyGarrisonChoice(
        gameState,
        step,
        action,
        randomNumberGenerator,
      );
    case "ended":
      return undefined;
  }
}

// Meets TR-3.
export function replayGame({
  gameSetup,
  seed,
  actions,
}: GameRecord): ReplayedGame {
  const randomNumberGenerator = createRandomNumberGenerator(seed);
  let gameState = startGame(gameSetup, randomNumberGenerator);
  for (const [index, action] of actions.entries()) {
    const next = applyAction(gameState, action, randomNumberGenerator);
    if (next === undefined) {
      throw new Error(
        `The engine rejected the game record's action at index ${String(index)}.`,
      );
    }
    gameState = next;
  }
  return { gameState, randomNumberGenerator };
}
