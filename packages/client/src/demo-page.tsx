import type { Board, Space } from "@dust-law/engine/src/board.js";
import type { DeployedEnforcer } from "@dust-law/engine/src/game-state.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import {
  createRandomNumberGenerator,
  type RandomNumberGenerator,
} from "@dust-law/engine/src/random-number-generator.js";
import { useState, type ReactNode } from "react";
import { BoardView } from "./board-view.js";
import {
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
import { playerColorOf } from "./demo-players.js";
import type { BoardEnforcer } from "./enforcer-drawing.js";
import type { PickedTile } from "./picked-tile.js";

interface Opening {
  readonly randomNumberGenerator: RandomNumberGenerator;
  readonly openingGame: DemoGame;
}

function openGame(seed: number): Opening {
  const randomNumberGenerator = createRandomNumberGenerator(seed);
  const openingGame = startDemoGame(randomNumberGenerator);
  return { randomNumberGenerator, openingGame };
}

function findHighlightedSpaces(board: Board, pickedTile: PickedTile): Space[] {
  return findPlacements(board, pickedTile.tile)
    .filter(({ rotation }) => rotation === pickedTile.rotation)
    .map(({ space }) => space);
}

function colorEnforcer({ playerId, segment }: DeployedEnforcer): BoardEnforcer {
  return { segment, color: playerColorOf(playerId) };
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
  const { gameState, step } = game;
  const { board, deployedEnforcers } = gameState;

  return (
    <div className="demo-page">
      <div className="demo-board">
        <BoardView
          board={board}
          highlightedSpaces={
            step.name === "lay"
              ? findHighlightedSpaces(board, step.pickedTile)
              : []
          }
          onChooseSpace={(space) => {
            setGame(layPickedTile(game, space, randomNumberGenerator));
          }}
          enforcers={deployedEnforcers.map(colorEnforcer)}
          deployableSegments={
            step.name === "deploy" ? step.deployableSegments : []
          }
          onChooseSegment={(segment) => {
            setGame(deployOnSegment(game, segment, randomNumberGenerator));
          }}
        />
      </div>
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
      />
    </div>
  );
}
