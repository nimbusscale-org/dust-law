import type { Board, Space } from "@dust-law/engine/src/board.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
} from "@dust-law/engine/src/game-state.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import type { ReactNode } from "react";
import { BoardView } from "./board-view.js";
import type { DemoGame } from "./demo-game.js";
import { playerColorOf } from "./demo-players.js";
import type { BoardEnforcer } from "./enforcer-drawing.js";
import type { PickedTile } from "./picked-tile.js";

function findHighlightedSpaces(board: Board, pickedTile: PickedTile): Space[] {
  return findPlacements(board, pickedTile.tile)
    .filter(({ rotation }) => rotation === pickedTile.rotation)
    .map(({ space }) => space);
}

function toBoardEnforcer({
  playerId,
  segment,
  isGarrison = false,
}: DeployedEnforcer): BoardEnforcer {
  return { segment, color: playerColorOf(playerId), isGarrison };
}

export function DemoBoard({
  game: { gameState, step },
  onChooseSpace,
  onChooseSegment,
  onChooseGarrison,
}: {
  readonly game: DemoGame;
  readonly onChooseSpace: (space: Space) => void;
  readonly onChooseSegment: (segment: EnforcerSegment) => void;
  readonly onChooseGarrison: (segment: EnforcerSegment) => void;
}): ReactNode {
  const { board, deployedEnforcers } = gameState;
  return (
    <div className="demo-board">
      <BoardView
        board={board}
        highlightedSpaces={
          step.name === "lay"
            ? findHighlightedSpaces(board, step.pickedTile)
            : []
        }
        onChooseSpace={onChooseSpace}
        enforcers={deployedEnforcers.map(toBoardEnforcer)}
        deployableSegments={
          step.name === "deploy" ? step.deployableSegments : []
        }
        onChooseSegment={onChooseSegment}
        garrisonChoices={
          step.name === "garrison" ? step.askedChoice.judgeSegments : []
        }
        onChooseGarrison={onChooseGarrison}
      />
    </div>
  );
}
