import { expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import { findDeployableSegments } from "./deploy.js";
import { applyAction, startGame } from "./engine.js";
import type { Action } from "./engine.js";
import { isSameSegment } from "./feature.js";
import type { DeployedEnforcer, GameState } from "./game-state.js";
import { findPlacements } from "./placement.js";
import { createRandomNumberGenerator } from "./random-number-generator.js";
import type { RandomNumberGenerator } from "./random-number-generator.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { Tile } from "./tile.js";

const PLAYER_IDS = ["Ada", "Bo", "Cy"];

interface TakenAction {
  readonly before: GameState;
  readonly action: Action;
  readonly after: GameState;
  // Counted here, from the actions alone.
  readonly turnNumber: number;
}

function pick<Item>(
  items: readonly Item[],
  chooser: RandomNumberGenerator,
): Item {
  const item = items[Math.floor(chooser() * items.length)];
  if (item === undefined) {
    throw new Error("There's nothing to pick from.");
  }
  return item;
}

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function apply(
  gameState: GameState,
  action: Action,
  generator: RandomNumberGenerator,
): GameState {
  const next = applyAction(gameState, action, generator);
  if (next === undefined) {
    throw new Error(`The engine rejected ${JSON.stringify(action)}.`);
  }
  return next;
}

function layActions(gameState: GameState): readonly Action[] {
  const { board, players, currentPlayerId: playerId } = gameState;
  const hand = players.find(({ id }) => id === playerId)?.hand ?? [];
  return hand.flatMap((tile, handIndex) =>
    findPlacements(board, tile).map(
      ({ space, rotation }) =>
        ({ type: "lay", playerId, handIndex, space, rotation }) as const,
    ),
  );
}

// Deploys and leaves a garrison wherever the rules allow it, so many enforcers share a feature.
function possibleActions(gameState: GameState): readonly Action[] {
  const { step, currentPlayerId: playerId } = gameState;
  switch (step.name) {
    case "lay":
      return layActions(gameState);
    case "discard":
      return [{ type: "discard", playerId, handIndex: 0 }];
    case "deploy": {
      const segments = findDeployableSegments(
        gameState,
        playerId,
        step.laidSpace,
      );
      return segments.length === 0
        ? [{ type: "skipDeploy", playerId }]
        : segments.map((segment) => ({ type: "deploy", playerId, segment }));
    }
    case "garrison":
      return step.choices.slice(0, 1).flatMap((choice) =>
        choice.enforcerSegments.map((segment) => ({
          type: "leaveGarrison" as const,
          playerId: choice.playerId,
          segment,
        })),
      );
    case "ended":
      return [];
  }
}

function playGame(seed: number): readonly TakenAction[] {
  const generator = createRandomNumberGenerator(seed);
  const chooser = createRandomNumberGenerator(seed + 1000);
  let current = startGame(
    { playerIds: PLAYER_IDS, tilesPerPlayer: 10 },
    generator,
  );
  let turnNumber = 0;
  const taken: TakenAction[] = [];
  while (current.step.name !== "ended") {
    const action = pick(possibleActions(current), chooser);
    turnNumber += action.type === "lay" || action.type === "discard" ? 1 : 0;
    const after = apply(current, action, generator);
    taken.push({ before: current, action, after, turnNumber });
    current = after;
  }
  return taken;
}

function scoredBy({ before, after }: TakenAction) {
  return after.scoredFeatures.slice(before.scoredFeatures.length);
}

// The enforcers on the board when the action's scoring starts.
function enforcersFor({
  before,
  action,
}: TakenAction): readonly DeployedEnforcer[] {
  return action.type === "deploy"
    ? [
        ...before.deployedEnforcers,
        { playerId: action.playerId, segment: action.segment },
      ]
    : before.deployedEnforcers;
}

function expectedPlayerCounts(takenAction: TakenAction) {
  return scoredBy(takenAction).map(({ segments }) => {
    const onFeature = enforcersFor(takenAction).filter((enforcer) =>
      segments.some((segment) => isSameSegment(segment, enforcer.segment)),
    );
    return takenAction.before.players
      .map(({ id }) => ({
        playerId: id,
        count: onFeature.filter(({ playerId }) => playerId === id).length,
      }))
      .filter(({ count }) => count > 0);
  });
}

it("gives each player's count on each scored feature, in turn order", () => {
  const takenActions = [1, 2, 3, 4, 5, 20].flatMap(playGame);
  const expected = takenActions.flatMap(expectedPlayerCounts);

  // FR-121-7.
  expect(
    takenActions.flatMap((takenAction) =>
      scoredBy(takenAction).map(({ playerCounts }) =>
        playerCounts.map(({ playerId, count }) => ({ playerId, count })),
      ),
    ),
  ).toEqual(expected);
  // FR-121-7: the games above have a feature with no player on it, one with two players, and one with
  // several of one player's enforcers.
  expect(expected.some((counts) => counts.length === 0)).toBe(true);
  expect(expected.some((counts) => counts.length > 1)).toBe(true);
  expect(expected.flat().some(({ count }) => count > 1)).toBe(true);
});

it("gives each scored feature and bounty claim the number of its turn", () => {
  const takenActions = [1, 2, 3, 4, 5, 6].flatMap(playGame);
  const claimsBy = ({ before, after }: TakenAction) =>
    after.bountyClaims.slice(before.bountyClaims.length);

  // FR-51-2: the scoring log says which turn each scored feature is from.
  expect(
    takenActions.flatMap((takenAction) =>
      scoredBy(takenAction).map(({ turnNumber }) => turnNumber),
    ),
  ).toEqual(
    takenActions.flatMap((takenAction) =>
      scoredBy(takenAction).map(() => takenAction.turnNumber),
    ),
  );
  const claimTurns = takenActions.flatMap((takenAction) =>
    claimsBy(takenAction).map(() => takenAction.turnNumber),
  );
  // FR-51-2: the scoring log says which turn each bounty claim is from.
  expect(
    takenActions.flatMap((takenAction) =>
      claimsBy(takenAction).map(({ turnNumber }) => turnNumber),
    ),
  ).toEqual(claimTurns);
  expect(claimTurns).not.toEqual([]);
  const finalTurns = takenActions
    .filter(({ after }) => after.step.name === "ended")
    .flatMap(scoredBy)
    .filter(({ type }) => type === "wasteland")
    .map(({ turnNumber }) => turnNumber);
  // FR-51-2: what final scoring scores has the last turn's number, and 3 players with 10 tiles each
  // take 30 turns.
  expect(new Set(finalTurns)).toEqual(new Set([30]));
});

it("counts a turn with a discard", () => {
  const generator = createRandomNumberGenerator(1);
  const newGame = startGame(
    { playerIds: ["Ada", "Bo"], tilesPerPlayer: 10 },
    generator,
  );
  const [first, second] = newGame.players;
  if (first === undefined || second === undefined) {
    throw new Error("The game doesn't have two players.");
  }
  // No side of the crossroads matches a side of the wall, so the first player's hand is stuck.
  const stuck: GameState = {
    ...newGame,
    board: layTile(emptyBoard, { x: 0, y: 0 }, shapeTile("wall"), 0),
    players: [
      { ...first, hand: [shapeTile("road-crossroads")] },
      { ...second, hand: [shapeTile("wall")] },
    ],
    step: { name: "discard" },
  };

  const discarded = apply(
    stuck,
    { type: "discard", playerId: first.id, handIndex: 0 },
    generator,
  );
  const laid = apply(
    discarded,
    {
      type: "lay",
      playerId: second.id,
      handIndex: 0,
      space: { x: 0, y: -1 },
      rotation: 180,
    },
    generator,
  );
  const scored = apply(
    laid,
    { type: "skipDeploy", playerId: second.id },
    generator,
  );

  // FR-51-2: the discard was turn 1, so the bastion the next tile finished is from turn 2.
  expect(
    scored.scoredFeatures.map(({ type, turnNumber }) => ({ type, turnNumber })),
  ).toEqual([{ type: "bastion", turnNumber: 2 }]);
});
