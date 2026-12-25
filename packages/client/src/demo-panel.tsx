import type { ReactNode } from "react";
import { DemoBountyList } from "./demo-bounty-list.js";
import type { DemoGame } from "./demo-game.js";
import { DemoGarrisonDecisions } from "./demo-garrison-decisions.js";
import { DemoHand } from "./demo-hand.js";
import { DemoLastDiscard } from "./demo-last-discard.js";
import { DemoLastScoring } from "./demo-last-scoring.js";
import { DemoPlayerList } from "./demo-player-list.js";
import { DemoStepContent } from "./demo-step-content.js";

function TileControls({
  game: { gameState, pickedTile },
  onChooseHandTile,
  onRotate,
}: {
  readonly game: DemoGame;
  readonly onChooseHandTile: (handIndex: number) => void;
  readonly onRotate: () => void;
}): ReactNode {
  return (
    <div className="demo-buttons">
      <DemoHand
        gameState={gameState}
        pickedHandIndex={pickedTile?.handIndex}
        onChooseHandTile={onChooseHandTile}
      />
      <button
        type="button"
        disabled={pickedTile === undefined}
        onClick={onRotate}
      >
        Rotate
      </button>
      <div>
        Tiles left to draw: <span data-tile-supply>{gameState.tileSupply}</span>
      </div>
    </div>
  );
}

export function DemoPanel({
  game,
  onChooseHandTile,
  onRotate,
  onSkip,
  onLeaveNoGarrison,
}: {
  readonly game: DemoGame;
  readonly onChooseHandTile: (handIndex: number) => void;
  readonly onRotate: () => void;
  readonly onSkip: () => void;
  readonly onLeaveNoGarrison: () => void;
}): ReactNode {
  const { gameState, lastDiscard } = game;
  return (
    <div className="demo-panel">
      <DemoPlayerList gameState={gameState} />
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
          bountiesInPlay={gameState.bountiesInPlay}
          bountyClaims={gameState.bountyClaims}
        />
      </div>
    </div>
  );
}
