import { DEFAULT_TILES_PER_PLAYER } from "@dust-law/engine/src/game-setup.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import {
  createRandomNumberGenerator,
  type RandomNumberGenerator,
} from "@dust-law/engine/src/random-number-generator.js";
import { useState, type ReactNode } from "react";
import { GameScreen } from "./game-screen.js";
import {
  chooseHandTile,
  decideOnDeploy,
  decideOnGarrison,
  layPickedTile,
  openDemoGame,
  rotateTileInGame,
  showDemoGame,
  startDemoGame,
  type DemoGame,
} from "./demo-game.js";
import type { ChoiceHandlers } from "./shown-game.js";

interface Opening {
  readonly randomNumberGenerator: RandomNumberGenerator;
  readonly openingGame: DemoGame;
}

function openGame(
  seed: number,
  tilesPerPlayer: number,
  openingGameState: GameState | undefined,
): Opening {
  const randomNumberGenerator = createRandomNumberGenerator(seed);
  const openingGame = openDemoGame(
    openingGameState ?? startDemoGame(tilesPerPlayer, randomNumberGenerator),
  );
  return { randomNumberGenerator, openingGame };
}

export function DemoPage({
  seed,
  tilesPerPlayer = DEFAULT_TILES_PER_PLAYER,
  openingGameState,
}: {
  // A whole number.
  readonly seed: number;
  // A whole number.
  readonly tilesPerPlayer?: number;
  // Takes the place of a new game. The seed still gives the draws.
  readonly openingGameState?: GameState;
}): ReactNode {
  // StrictMode runs a state initializer twice, so the generator is made in the same one as the first
  // draw. Each run then draws from a generator of its own.
  const [{ randomNumberGenerator, openingGame }] = useState(() =>
    openGame(seed, tilesPerPlayer, openingGameState),
  );
  // Each handler works out the next game before it sets the state, because StrictMode runs a function
  // passed to a state setter twice, and a second run would draw again.
  const [game, setGame] = useState(openingGame);

  const choiceHandlers: ChoiceHandlers = {
    onChooseSpace: (space) => {
      setGame(layPickedTile(game, space, randomNumberGenerator));
    },
    onChooseSegment: (segment) => {
      setGame(decideOnDeploy(game, segment, randomNumberGenerator));
    },
    onChooseGarrison: (segment) => {
      setGame(decideOnGarrison(game, segment, randomNumberGenerator));
    },
    onChooseHandTile: (handIndex) => {
      setGame(chooseHandTile(game, handIndex, randomNumberGenerator));
    },
    onRotate: () => {
      setGame(rotateTileInGame(game));
    },
    onSkip: () => {
      setGame(decideOnDeploy(game, undefined, randomNumberGenerator));
    },
    onLeaveNoGarrison: () => {
      setGame(decideOnGarrison(game, undefined, randomNumberGenerator));
    },
  };

  return (
    <GameScreen game={showDemoGame(game)} choiceHandlers={choiceHandlers} />
  );
}
