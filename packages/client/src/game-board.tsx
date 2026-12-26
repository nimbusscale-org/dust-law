import type { Board, Space } from "@dust-law/engine/src/board.js";
import { findDeadZones } from "@dust-law/engine/src/dead-zones.js";
import { findDeployableSegments } from "@dust-law/engine/src/deploy.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
} from "@dust-law/engine/src/game-state.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import { useMemo, type ReactNode } from "react";
import { BoardView } from "./board-view.js";
import type { BoardEnforcer } from "./enforcer-drawing.js";
import type { PickedTile } from "./picked-tile.js";
import { cssColorOf } from "./player-colors.js";
import type { ChoiceHandlers, GameView, ShownGame } from "./shown-game.js";

function findHighlightedSpaces(board: Board, pickedTile: PickedTile): Space[] {
  return findPlacements(board, pickedTile.tile)
    .filter(({ rotation }) => rotation === pickedTile.rotation)
    .map(({ space }) => space);
}

function toBoardEnforcer(
  { playerId, segment, isGarrison = false }: DeployedEnforcer,
  players: GameView["players"],
): BoardEnforcer {
  return { segment, color: cssColorOf(players, playerId), isGarrison };
}

function findSegmentChoices({ gameView, offersChoices }: ShownGame): {
  readonly deployableSegments?: readonly EnforcerSegment[];
  readonly garrisonChoices?: readonly EnforcerSegment[];
} {
  const { step, currentPlayerId } = gameView;
  if (offersChoices && step.name === "deploy") {
    return {
      deployableSegments: findDeployableSegments(
        gameView,
        currentPlayerId,
        step.laidSpace,
      ),
    };
  }
  return offersChoices && step.name === "garrison"
    ? { garrisonChoices: step.choices[0]?.enforcerSegments ?? [] }
    : {};
}

export function GameBoard({
  game,
  onChooseSpace,
  onChooseSegment,
  onChooseGarrison,
}: {
  readonly game: ShownGame;
} & Pick<
  ChoiceHandlers,
  "onChooseSpace" | "onChooseSegment" | "onChooseGarrison"
>): ReactNode {
  const { gameView, pickedTile } = game;
  const { board, deployedEnforcers, players } = gameView;
  // Memoized because `game` can hold a different picked tile and still the same board.
  const deadZones = useMemo(() => findDeadZones(board), [board]);
  return (
    <div className="game-board">
      <BoardView
        board={board}
        deadZones={deadZones}
        highlightedSpaces={
          pickedTile === undefined
            ? []
            : findHighlightedSpaces(board, pickedTile)
        }
        onChooseSpace={onChooseSpace}
        enforcers={deployedEnforcers.map((enforcer) =>
          toBoardEnforcer(enforcer, players),
        )}
        {...findSegmentChoices(game)}
        onChooseSegment={onChooseSegment}
        onChooseGarrison={onChooseGarrison}
      />
    </div>
  );
}
