import type { ReactNode } from "react";
import { DemoBountyList } from "./demo-bounty-list.js";
import { DemoGarrisonDecisions } from "./demo-garrison-decisions.js";
import { DemoHand } from "./demo-hand.js";
import { DemoLastDiscard } from "./demo-last-discard.js";
import { DemoLastScoring } from "./demo-last-scoring.js";
import { DemoPlayerList } from "./demo-player-list.js";
import { DemoStepContent } from "./demo-step-content.js";
import type { ChoiceHandlers, ShownGame } from "./shown-game.js";

function TileControls({
  game,
  onChooseHandTile,
  onRotate,
}: {
  readonly game: ShownGame;
} & Pick<ChoiceHandlers, "onChooseHandTile" | "onRotate">): ReactNode {
  return (
    <div className="demo-buttons">
      <DemoHand game={game} onChooseHandTile={onChooseHandTile} />
      <button
        type="button"
        disabled={game.pickedTile === undefined}
        onClick={onRotate}
      >
        Rotate
      </button>
      <div>
        Tiles left to draw:{" "}
        <span data-tile-supply>{game.gameView.tileSupply}</span>
      </div>
    </div>
  );
}

export function DemoPanel({
  game,
  heading,
  footer,
  onChooseHandTile,
  onRotate,
  onSkip,
  onLeaveNoGarrison,
}: {
  readonly game: ShownGame;
  readonly heading?: ReactNode;
  readonly footer?: ReactNode;
} & Pick<
  ChoiceHandlers,
  "onChooseHandTile" | "onRotate" | "onSkip" | "onLeaveNoGarrison"
>): ReactNode {
  const { gameView, lastDiscard } = game;
  return (
    <div className="demo-panel">
      {heading}
      <DemoPlayerList gameView={gameView} />
      <div className="demo-panel-scroll">
        <div className="demo-tile-slot">
          <DemoStepContent
            game={game}
            onSkip={onSkip}
            onLeaveNoGarrison={onLeaveNoGarrison}
          />
        </div>
        <TileControls
          game={game}
          onChooseHandTile={onChooseHandTile}
          onRotate={onRotate}
        />
        {lastDiscard && <DemoLastDiscard discard={lastDiscard} />}
        <DemoGarrisonDecisions decisions={game.garrisonDecisions} />
        <DemoLastScoring
          scoredFeatures={game.lastScoredFeatures}
          bountyClaims={game.lastBountyClaims}
        />
        <DemoBountyList
          bountiesInPlay={gameView.bountiesInPlay}
          bountyClaims={gameView.bountyClaims}
        />
        {footer}
      </div>
    </div>
  );
}
