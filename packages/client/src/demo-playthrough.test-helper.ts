import type { Space } from "@dust-law/engine/src/board.js";
import type { BountyClaim } from "@dust-law/engine/src/bounty.js";
import { findDeployableSegments } from "@dust-law/engine/src/deploy.js";
import {
  applyAction,
  startGame,
  type Action,
  type GameSetup,
} from "@dust-law/engine/src/engine.js";
import type {
  EnforcerSegment,
  GameState,
} from "@dust-law/engine/src/game-state.js";
import type { GarrisonChoice } from "@dust-law/engine/src/garrison.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import {
  createRandomNumberGenerator,
  type RandomNumberGenerator,
} from "@dust-law/engine/src/random-number-generator.js";
import type { ScoredFeature } from "@dust-law/engine/src/score.js";

const SEEDS_TO_TRY = 200;

export const DEMO_SETUP: GameSetup = {
  playerIds: ["Red", "Blue", "Green"],
  tilesPerPlayer: 10,
};

export interface TakenAction {
  readonly before: GameState;
  readonly action: Action;
  readonly after: GameState;
}

export interface Turn {
  readonly takenActions: readonly TakenAction[];
  readonly after: GameState;
  readonly scoredFeatures: readonly ScoredFeature[];
  readonly claims: readonly BountyClaim[];
}

export interface Game {
  readonly seed: number;
  readonly turns: readonly Turn[];
  readonly lastTurn: Turn;
}

export interface Strategy {
  // Gives each choice to try, with undefined for a skip.
  readonly segmentsToTry: (
    deployable: readonly EnforcerSegment[],
    turnIndex: number,
  ) => readonly (EnforcerSegment | undefined)[];
  // Gives undefined to leave no garrison.
  readonly chooseGarrison: (
    choice: GarrisonChoice,
    choiceIndex: number,
  ) => EnforcerSegment | undefined;
  // The turn with the highest rank is played, or the first one of them.
  readonly rankTurn: (turn: Turn) => number;
}

export function currentHandOf(gameState: GameState) {
  const { players, currentPlayerId } = gameState;
  return players.find(({ id }) => id === currentPlayerId)?.hand ?? [];
}

export function layingsOf(gameState: GameState) {
  return currentHandOf(gameState).flatMap((tile, handIndex) =>
    findPlacements(gameState.board, tile).map(
      ({ space, rotation }) =>
        ({
          type: "lay",
          playerId: gameState.currentPlayerId,
          handIndex,
          space,
          rotation,
        }) as const,
    ),
  );
}

export function takeAction(
  before: GameState,
  action: Action,
  generator: RandomNumberGenerator,
): TakenAction {
  const after = applyAction(before, action, generator);
  if (after === undefined) {
    throw new Error(`The engine rejected ${JSON.stringify(action)}.`);
  }
  return { before, action, after };
}

export function deployableIn(gameState: GameState): readonly EnforcerSegment[] {
  const { step, currentPlayerId } = gameState;
  return step.name === "deploy"
    ? findDeployableSegments(gameState, currentPlayerId, step.laidSpace)
    : [];
}

export function askedChoiceIn({ step }: GameState): GarrisonChoice | undefined {
  return step.name === "garrison" ? step.choices[0] : undefined;
}

export function garrisonActionsIn({
  takenActions,
}: Turn): readonly TakenAction[] {
  return takenActions.filter(({ before }) => before.step.name === "garrison");
}

export function layActionOf({ takenActions: [lay] }: Turn): TakenAction & {
  readonly laidSpace: Space;
} {
  if (lay?.action.type !== "lay") {
    throw new Error("The turn lays no tile.");
  }
  return { ...lay, laidSpace: lay.action.space };
}

function deployAction(
  playerId: string,
  segment: EnforcerSegment | undefined,
): Action {
  return segment === undefined
    ? { type: "skipDeploy", playerId }
    : { type: "deploy", playerId, segment };
}

function toTurn(takenActions: readonly [TakenAction, ...TakenAction[]]): Turn {
  const [{ before }] = takenActions;
  const { after } = takenActions.at(-1) ?? takenActions[0];
  return {
    takenActions,
    after,
    scoredFeatures: after.scoredFeatures.slice(before.scoredFeatures.length),
    claims: after.bountyClaims.slice(before.bountyClaims.length),
  };
}

function finishTurn(
  takenActions: readonly [TakenAction, ...TakenAction[]],
  { chooseGarrison }: Strategy,
  generator: RandomNumberGenerator,
): Turn {
  const taken: [TakenAction, ...TakenAction[]] = [...takenActions];
  let current = (taken.at(-1) ?? taken[0]).after;
  let choice = askedChoiceIn(current);
  for (let index = 0; choice !== undefined; index += 1) {
    const { playerId } = choice;
    const segment = chooseGarrison(choice, index);
    const action: Action =
      segment === undefined
        ? { type: "skipGarrison", playerId }
        : { type: "leaveGarrison", playerId, segment };
    const next = takeAction(current, action, generator);
    taken.push(next);
    current = next.after;
    choice = askedChoiceIn(current);
  }
  return toTurn(taken);
}

// Each way the turn could go. The tile supply is taken as empty, so trying a turn draws no tile. That
// saves time, and takes no number from the game's generator.
function possibleTurns(
  gameState: GameState,
  strategy: Strategy,
  turnIndex: number,
): readonly Turn[] {
  const generator = createRandomNumberGenerator(0);
  const withoutDraws = { ...gameState, tileSupply: 0 };
  return layingsOf(gameState).flatMap((action) => {
    const lay = takeAction(withoutDraws, action, generator);
    if (lay.after.step.name !== "deploy") {
      return [finishTurn([lay], strategy, generator)];
    }
    return strategy
      .segmentsToTry(deployableIn(lay.after), turnIndex)
      .map((segment) => {
        const choice = deployAction(gameState.currentPlayerId, segment);
        const deploy = takeAction(lay.after, choice, generator);
        return finishTurn([lay, deploy], strategy, generator);
      });
  });
}

function playTurn(
  gameState: GameState,
  { takenActions }: Turn,
  generator: RandomNumberGenerator,
): Turn {
  let current = gameState;
  const [first, ...others] = takenActions.map(({ action }) => {
    const taken = takeAction(current, action, generator);
    current = taken.after;
    return taken;
  });
  if (first === undefined) {
    throw new Error("The turn has no action.");
  }
  return toTurn([first, ...others]);
}

// Meets CS-113-1. The game stops after the turn that's wanted, which is never the game's last. The
// turn that isWanted checks has drawn no tile, but the previous turns have. A game with a stuck hand
// is given up.
export function findGame(
  firstSeed: number,
  strategy: Strategy,
  isWanted: (turn: Turn, previousTurns: readonly Turn[]) => boolean,
): Game {
  for (let seed = firstSeed; seed < firstSeed + SEEDS_TO_TRY; seed += 1) {
    const generator = createRandomNumberGenerator(seed);
    let current = startGame(DEMO_SETUP, generator);
    const turns: Turn[] = [];
    while (current.step.name === "lay") {
      const options = possibleTurns(current, strategy, turns.length);
      const wanted = options.find(
        (turn) => turn.after.step.name !== "ended" && isWanted(turn, turns),
      );
      const ranked = options.map((turn) => ({
        turn,
        rank: strategy.rankTurn(turn),
      }));
      const best = ranked.reduce((one, other) =>
        other.rank > one.rank ? other : one,
      );
      const played = playTurn(current, wanted ?? best.turn, generator);
      turns.push(played);
      if (wanted !== undefined) {
        return { seed, turns, lastTurn: played };
      }
      current = played.after;
    }
  }
  throw new Error("No seed gives the game this test needs.");
}
