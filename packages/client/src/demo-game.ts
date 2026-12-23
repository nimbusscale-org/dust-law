import {
  emptyBoard,
  layTile,
  type Board,
  type Space,
} from "@dust-law/engine/src/board.js";
import {
  deployEnforcer,
  findDeployableSegments,
} from "@dust-law/engine/src/deploy.js";
import type {
  EnforcerSegment,
  GameState,
} from "@dust-law/engine/src/game-state.js";
import type { RandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import {
  scoreLaidTile,
  type ScoredFeature,
} from "@dust-law/engine/src/score.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { drawTile } from "@dust-law/engine/src/tile-generator.js";
import { DEMO_PLAYERS, FIRST_PLAYER, nextPlayerName } from "./demo-players.js";
import { rotatePickedTile, type PickedTile } from "./picked-tile.js";

const START_SHAPE_ID = "open";
const ENFORCERS_PER_PLAYER = 7;

interface LayStep {
  readonly name: "lay";
  readonly pickedTile: PickedTile;
}

interface DeployStep {
  readonly name: "deploy";
  readonly laidSpace: Space;
  readonly deployableSegments: readonly EnforcerSegment[];
}

export interface DemoGame {
  // Each player's ID is their name.
  readonly gameState: GameState;
  readonly currentPlayerName: string;
  readonly step: LayStep | DeployStep;
  // Empty from when a tile is laid until it's scored.
  readonly lastScoredFeatures: readonly ScoredFeature[];
}

function layStartTile(): Board {
  const shape = shapeCatalog.shapes.find(({ id }) => id === START_SHAPE_ID);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape "${START_SHAPE_ID}".`);
  }
  return layTile(emptyBoard, { x: 0, y: 0 }, shape.tile, 0);
}

function drawForLayStep(
  board: Board,
  randomNumberGenerator: RandomNumberGenerator,
): LayStep {
  const tile = drawTile(board, randomNumberGenerator);
  return { name: "lay", pickedTile: { tile, rotation: 0 } };
}

export function startDemoGame(
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  const board = layStartTile();
  return {
    gameState: {
      board,
      players: DEMO_PLAYERS.map(({ name }) => ({
        id: name,
        enforcerSupply: ENFORCERS_PER_PLAYER,
        pointsTotal: 0,
      })),
      deployedEnforcers: [],
    },
    currentPlayerName: FIRST_PLAYER.name,
    step: drawForLayStep(board, randomNumberGenerator),
    lastScoredFeatures: [],
  };
}

export function rotateTileInGame(game: DemoGame): DemoGame {
  const { step } = game;
  return step.name === "lay"
    ? {
        ...game,
        step: { ...step, pickedTile: rotatePickedTile(step.pickedTile) },
      }
    : game;
}

export function drawAnotherTile(
  game: DemoGame,
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  return game.step.name === "lay"
    ? {
        ...game,
        step: drawForLayStep(game.gameState.board, randomNumberGenerator),
      }
    : game;
}

// Meets FR-121.
function scoreAndStartNextTurn(
  game: DemoGame,
  laidSpace: Space,
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  const { gameState, scoredFeatures } = scoreLaidTile(
    game.gameState,
    laidSpace,
  );
  return {
    gameState,
    currentPlayerName: nextPlayerName(game.currentPlayerName),
    step: drawForLayStep(gameState.board, randomNumberGenerator),
    lastScoredFeatures: scoredFeatures,
  };
}

export function layPickedTile(
  game: DemoGame,
  space: Space,
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  const { gameState, currentPlayerName, step } = game;
  if (step.name !== "lay") {
    return game;
  }
  const { tile, rotation } = step.pickedTile;
  const laidGameState = {
    ...gameState,
    board: layTile(gameState.board, space, tile, rotation),
  };
  const deployableSegments = findDeployableSegments(
    laidGameState,
    currentPlayerName,
    space,
  );
  const laidGame: DemoGame = {
    gameState: laidGameState,
    currentPlayerName,
    step: { name: "deploy", laidSpace: space, deployableSegments },
    lastScoredFeatures: [],
  };
  return deployableSegments.length > 0
    ? laidGame
    : scoreAndStartNextTurn(laidGame, space, randomNumberGenerator);
}

export function skipDeploy(
  game: DemoGame,
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  return game.step.name === "deploy"
    ? scoreAndStartNextTurn(game, game.step.laidSpace, randomNumberGenerator)
    : game;
}

export function deployOnSegment(
  game: DemoGame,
  segment: EnforcerSegment,
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  if (game.step.name !== "deploy") {
    return game;
  }
  const { laidSpace } = game.step;
  const gameState = deployEnforcer(game.gameState, {
    playerId: game.currentPlayerName,
    laidSpace,
    segment,
  });
  if (gameState === undefined) {
    throw new Error("The engine refused a segment it listed as deployable.");
  }
  return scoreAndStartNextTurn(
    { ...game, gameState },
    laidSpace,
    randomNumberGenerator,
  );
}
