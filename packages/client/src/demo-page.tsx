import {
  createRandomNumberGenerator,
  type RandomNumberGenerator,
} from "@dust-law/engine/src/random-number-generator.js";
import { useState, type ReactNode } from "react";
import { DemoBoard } from "./demo-board.js";
import {
  decideOnGarrison,
  deployOnSegment,
  drawAnotherTile,
  layPickedTile,
  rotateTileInGame,
  skipDeploy,
  startDemoGame,
  type DemoGame,
} from "./demo-game.js";
import "./demo-page.css";
import { DemoPanel } from "./demo-panel.js";

interface Opening {
  readonly randomNumberGenerator: RandomNumberGenerator;
  readonly openingGame: DemoGame;
}

function openGame(seed: number): Opening {
  const randomNumberGenerator = createRandomNumberGenerator(seed);
  const openingGame = startDemoGame(randomNumberGenerator);
  return { randomNumberGenerator, openingGame };
}

export function DemoPage({
  seed,
}: {
  // A whole number.
  readonly seed: number;
}): ReactNode {
  // StrictMode runs a state initializer twice, so the generator is made in the same one as the first
  // draw. Each run then draws from a generator of its own.
  const [{ randomNumberGenerator, openingGame }] = useState(() =>
    openGame(seed),
  );
  // Each handler works out the next game before it sets the state, because StrictMode runs a function
  // passed to a state setter twice, and a second run would draw again.
  const [game, setGame] = useState(openingGame);

  return (
    <div className="demo-page">
      <DemoBoard
        game={game}
        onChooseSpace={(space) => {
          setGame(layPickedTile(game, space, randomNumberGenerator));
        }}
        onChooseSegment={(segment) => {
          setGame(deployOnSegment(game, segment, randomNumberGenerator));
        }}
        onChooseGarrison={(segment) => {
          setGame(decideOnGarrison(game, segment, randomNumberGenerator));
        }}
      />
      <DemoPanel
        game={game}
        onRotate={() => {
          setGame(rotateTileInGame(game));
        }}
        onDrawAnotherTile={() => {
          setGame(drawAnotherTile(game, randomNumberGenerator));
        }}
        onSkip={() => {
          setGame(skipDeploy(game, randomNumberGenerator));
        }}
        onLeaveNoGarrison={() => {
          setGame(decideOnGarrison(game, undefined, randomNumberGenerator));
        }}
      />
    </div>
  );
}
