import type { ReactNode } from "react";
import { DemoBoard } from "./demo-board.js";
import "./demo-page.css";
import { DemoPanel } from "./demo-panel.js";
import { PlayersContext } from "./players-context.js";
import type { ChoiceHandlers, ShownGame } from "./shown-game.js";

export function DemoGameScreen({
  game,
  choiceHandlers,
  panelHeading,
  panelFooter,
}: {
  readonly game: ShownGame;
  readonly choiceHandlers: ChoiceHandlers;
  readonly panelHeading?: ReactNode;
  readonly panelFooter?: ReactNode;
}): ReactNode {
  return (
    <PlayersContext value={game.gameView.players}>
      <div className="demo-page">
        <DemoBoard game={game} {...choiceHandlers} />
        <DemoPanel
          game={game}
          heading={panelHeading}
          footer={panelFooter}
          {...choiceHandlers}
        />
      </div>
    </PlayersContext>
  );
}
