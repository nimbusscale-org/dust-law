import {
  emptyBoard,
  layTile,
  type Board,
  type Space,
} from "@dust-law/engine/src/board.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { useState, type ReactNode } from "react";
import { BoardView } from "./board-view.js";
import "./demo-page.css";
import { DemoPanel } from "./demo-panel.js";
import { unrotatedTile, type PickedTile } from "./picked-tile.js";

const START_SHAPE_ID = "open";

function layStartTile(): Board {
  const shape = shapeCatalog.shapes.find(({ id }) => id === START_SHAPE_ID);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape "${START_SHAPE_ID}".`);
  }
  return layTile(emptyBoard, { x: 0, y: 0 }, shape.tile, 0);
}

function findHighlightedSpaces(
  board: Board,
  pickedTile: PickedTile | undefined,
): Space[] {
  if (pickedTile === undefined) {
    return [];
  }
  return findPlacements(board, unrotatedTile(pickedTile))
    .filter(({ rotation }) => rotation === pickedTile.rotation)
    .map(({ space }) => space);
}

export function DemoPage(): ReactNode {
  const [board, setBoard] = useState(layStartTile);
  const [pickedTile, setPickedTile] = useState<PickedTile>();

  const layPickedTile = (space: Space): void => {
    if (pickedTile !== undefined) {
      setBoard(
        layTile(board, space, unrotatedTile(pickedTile), pickedTile.rotation),
      );
    }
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
      <DemoPanel pickedTile={pickedTile} onChange={setPickedTile} />
    </div>
  );
}
