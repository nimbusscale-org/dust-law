import type { ReactNode } from "react";
import { GameBoard } from "./game-board.js";
import "./game-page.css";
import { GamePanel } from "./game-panel.js";
import { PlayersContext } from "./players-context.js";
import type { ChoiceHandlers, ShownGame } from "./shown-game.js";

export function GameScreen({
  game,
  choiceHandlers,
  panelHeading,
}: {
  readonly game: ShownGame;
  readonly choiceHandlers: ChoiceHandlers;
  readonly panelHeading?: ReactNode;
}): ReactNode {
  const hasEnded = game.gameView.step.name === "ended";
  return (
    <PlayersContext value={game.gameView.players}>
      <div className={hasEnded ? "game-screen has-ended" : "game-screen"}>
        <GameBoard game={game} {...choiceHandlers} />
        <GamePanel game={game} heading={panelHeading} {...choiceHandlers} />
      </div>
    </PlayersContext>
  );
}
