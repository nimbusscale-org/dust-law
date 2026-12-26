import type { ReactNode } from "react";
import { BountyList } from "./bounty-list.js";
import { GarrisonDecisions } from "./garrison-decisions.js";
import { Hand } from "./hand.js";
import { LastDiscard } from "./last-discard.js";
import { RulesButton } from "./rules-button.js";
import { ScoringList } from "./scoring-list.js";
import { PlayerList } from "./player-list.js";
import { ScoringLog } from "./scoring-log.js";
import { StepContent } from "./step-content.js";
import type { ChoiceHandlers, ShownGame } from "./shown-game.js";

function TileControls({
  game,
  onChooseHandTile,
  onRotate,
}: {
  readonly game: ShownGame;
} & Pick<ChoiceHandlers, "onChooseHandTile" | "onRotate">): ReactNode {
  return (
    <div className="tile-controls">
      {game.gameView.step.name !== "ended" && (
        <>
          <Hand game={game} onChooseHandTile={onChooseHandTile} />
          <button
            type="button"
            disabled={game.pickedTile === undefined}
            onClick={onRotate}
          >
            Rotate
          </button>
        </>
      )}
      <div className="tile-supply-row">
        <span>
          Tiles left to draw:{" "}
          <span data-tile-supply>{game.gameView.tileSupply}</span>
        </span>
        <RulesButton />
      </div>
    </div>
  );
}

export function GamePanel({
  game,
  heading,
  onChooseHandTile,
  onRotate,
  onSkip,
  onLeaveNoGarrison,
}: {
  readonly game: ShownGame;
  readonly heading?: ReactNode;
} & Pick<
  ChoiceHandlers,
  "onChooseHandTile" | "onRotate" | "onSkip" | "onLeaveNoGarrison"
>): ReactNode {
  const { gameView, lastDiscard } = game;
  return (
    <div className="game-panel">
      {heading}
      <PlayerList gameView={gameView} />
      <div className="game-panel-scroll">
        <div className="game-panel-content">
          <StepContent
            game={game}
            onSkip={onSkip}
            onLeaveNoGarrison={onLeaveNoGarrison}
          />
          <TileControls
            game={game}
            onChooseHandTile={onChooseHandTile}
            onRotate={onRotate}
          />
          {lastDiscard && <LastDiscard discard={lastDiscard} />}
          <GarrisonDecisions decisions={game.garrisonDecisions} />
          <ScoringList
            scoredFeatures={game.lastScoredFeatures}
            bountyClaims={game.lastBountyClaims}
          />
          <ScoringLog gameView={gameView} />
          <BountyList
            bountiesInPlay={gameView.bountiesInPlay}
            bountyClaims={gameView.bountyClaims}
          />
        </div>
      </div>
    </div>
  );
}
