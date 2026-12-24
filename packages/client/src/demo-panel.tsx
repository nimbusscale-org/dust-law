import { rotateTile } from "@dust-law/engine/src/rotation.js";
import type { ReactNode } from "react";
import { DemoBountyList } from "./demo-bounty-list.js";
import type { DemoGame } from "./demo-game.js";
import { DemoGarrisonDecisions } from "./demo-garrison-decisions.js";
import { DemoLastScoring } from "./demo-last-scoring.js";
import { DemoPlayerList } from "./demo-player-list.js";
import { DemoPlayerName } from "./demo-player-name.js";
import type { PickedTile } from "./picked-tile.js";
import { TileDrawing } from "./tile-drawing.js";
import { TILE_SIZE } from "./tile-geometry.js";

const PICTURE_SEED = 1;

function PickedTilePicture({
  pickedTile,
}: {
  readonly pickedTile: PickedTile;
}): ReactNode {
  return (
    <svg
      data-picked-tile
      viewBox={`0 0 ${String(TILE_SIZE)} ${String(TILE_SIZE)}`}
      className="demo-tile-picture"
      aria-hidden
    >
      <TileDrawing
        tile={rotateTile(pickedTile.tile, pickedTile.rotation)}
        seed={PICTURE_SEED}
      />
    </svg>
  );
}

function DeployChoice({
  playerName,
  onSkip,
}: {
  readonly playerName: string;
  readonly onSkip: () => void;
}): ReactNode {
  return (
    <div className="demo-choice">
      <p>
        <DemoPlayerName name={playerName} />, tap a marker to deploy
      </p>
      <button type="button" onClick={onSkip}>
        Skip
      </button>
    </div>
  );
}

function GarrisonChoice({
  playerName,
  onLeaveNoGarrison,
}: {
  readonly playerName: string;
  readonly onLeaveNoGarrison: () => void;
}): ReactNode {
  return (
    <div className="demo-choice">
      <p data-garrison-asked={playerName}>
        <DemoPlayerName name={playerName} />, tap a judge to leave
      </p>
      <button type="button" onClick={onLeaveNoGarrison}>
        No garrison
      </button>
    </div>
  );
}

function StepContent({
  game: { currentPlayerName, step },
  onSkip,
  onLeaveNoGarrison,
}: {
  readonly game: DemoGame;
  readonly onSkip: () => void;
  readonly onLeaveNoGarrison: () => void;
}): ReactNode {
  switch (step.name) {
    case "lay":
      return <PickedTilePicture pickedTile={step.pickedTile} />;
    case "deploy":
      return <DeployChoice playerName={currentPlayerName} onSkip={onSkip} />;
    case "garrison":
      return (
        <GarrisonChoice
          playerName={step.askedChoice.playerId}
          onLeaveNoGarrison={onLeaveNoGarrison}
        />
      );
  }
}

export function DemoPanel({
  game,
  onRotate,
  onDrawAnotherTile,
  onSkip,
  onLeaveNoGarrison,
}: {
  readonly game: DemoGame;
  readonly onRotate: () => void;
  readonly onDrawAnotherTile: () => void;
  readonly onSkip: () => void;
  readonly onLeaveNoGarrison: () => void;
}): ReactNode {
  const hasNoPickedTile = game.step.name !== "lay";
  return (
    <div className="demo-panel">
      <DemoPlayerList
        players={game.gameState.players}
        currentPlayerName={game.currentPlayerName}
      />
      <div className="demo-panel-scroll">
        <div className="demo-tile-slot">
          <StepContent
            game={game}
            onSkip={onSkip}
            onLeaveNoGarrison={onLeaveNoGarrison}
          />
        </div>
        <div className="demo-buttons">
          <button type="button" disabled={hasNoPickedTile} onClick={onRotate}>
            Rotate
          </button>
          <button
            type="button"
            disabled={hasNoPickedTile}
            onClick={onDrawAnotherTile}
          >
            Draw another tile
          </button>
        </div>
        <DemoGarrisonDecisions decisions={game.garrisonDecisions} />
        <DemoLastScoring
          scoredFeatures={game.lastScoredFeatures}
          bountyClaims={game.lastBountyClaims}
        />
        <DemoBountyList bountyClaims={game.gameState.bountyClaims} />
      </div>
    </div>
  );
}
