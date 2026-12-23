import {
  emptyBoard,
  layTile,
  type Board,
  type Space,
} from "@dust-law/engine/src/board.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import {
  createRandomNumberGenerator,
  type RandomNumberGenerator,
} from "@dust-law/engine/src/random-number-generator.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { drawTile } from "@dust-law/engine/src/tile-generator.js";
import { useState, type ReactNode } from "react";
import { BoardView } from "./board-view.js";
import "./demo-page.css";
import { DemoPanel } from "./demo-panel.js";
import { rotatePickedTile, type PickedTile } from "./picked-tile.js";

const START_SHAPE_ID = "open";

interface OpeningDraw {
  readonly randomNumberGenerator: RandomNumberGenerator;
  readonly startBoard: Board;
  readonly firstPickedTile: PickedTile;
}

function layStartTile(): Board {
  const shape = shapeCatalog.shapes.find(({ id }) => id === START_SHAPE_ID);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape "${START_SHAPE_ID}".`);
  }
  return layTile(emptyBoard, { x: 0, y: 0 }, shape.tile, 0);
}

function drawPickedTile(
  board: Board,
  randomNumberGenerator: RandomNumberGenerator,
): PickedTile {
  return { tile: drawTile(board, randomNumberGenerator), rotation: 0 };
}

function makeOpeningDraw(seed: number): OpeningDraw {
  const randomNumberGenerator = createRandomNumberGenerator(seed);
  const startBoard = layStartTile();
  const firstPickedTile = drawPickedTile(startBoard, randomNumberGenerator);
  return { randomNumberGenerator, startBoard, firstPickedTile };
}

function findHighlightedSpaces(board: Board, pickedTile: PickedTile): Space[] {
  return findPlacements(board, pickedTile.tile)
    .filter(({ rotation }) => rotation === pickedTile.rotation)
    .map(({ space }) => space);
}

export function DemoPage({
  seed,
}: {
  // A whole number.
  readonly seed: number;
}): ReactNode {
  // StrictMode runs a state initializer twice, so the generator is made in the same one as the first
  // draw. Each run then draws from a generator of its own.
  const [{ randomNumberGenerator, startBoard, firstPickedTile }] = useState(
    () => makeOpeningDraw(seed),
  );
  const [board, setBoard] = useState(startBoard);
  const [pickedTile, setPickedTile] = useState(firstPickedTile);

  // Draws before it sets the state, because StrictMode runs a function passed to a state setter
  // twice.
  const drawFor = (nextBoard: Board): void => {
    const nextPickedTile = drawPickedTile(nextBoard, randomNumberGenerator);
    setPickedTile(nextPickedTile);
  };
  const layPickedTile = (space: Space): void => {
    const nextBoard = layTile(
      board,
      space,
      pickedTile.tile,
      pickedTile.rotation,
    );
    setBoard(nextBoard);
    drawFor(nextBoard);
  };

  return (
    <div className="demo-page">
      <div className="demo-board">
        <BoardView
          board={board}
          highlightedSpaces={findHighlightedSpaces(board, pickedTile)}
          onChooseSpace={layPickedTile}
        />
      </div>
      <DemoPanel
        pickedTile={pickedTile}
        onRotate={() => {
          setPickedTile(rotatePickedTile(pickedTile));
        }}
        onDrawAnotherTile={() => {
          drawFor(board);
        }}
      />
    </div>
  );
}
