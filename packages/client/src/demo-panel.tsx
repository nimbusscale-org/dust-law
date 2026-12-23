import { rotateTile } from "@dust-law/engine/src/rotation.js";
import type { ReactNode } from "react";
import type { DemoGame } from "./demo-game.js";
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
    <div className="demo-deploy-choice">
      <p>
        <DemoPlayerName name={playerName} />, tap a marker to deploy
      </p>
      <button type="button" onClick={onSkip}>
        Skip
      </button>
    </div>
  );
}

export function DemoPanel({
  game: { gameState, currentPlayerName, step, lastScoredFeatures },
  onRotate,
  onDrawAnotherTile,
  onSkip,
}: {
  readonly game: DemoGame;
  readonly onRotate: () => void;
  readonly onDrawAnotherTile: () => void;
  readonly onSkip: () => void;
}): ReactNode {
  const isDeployStep = step.name === "deploy";
  return (
    <div className="demo-panel">
      <DemoPlayerList
        players={gameState.players}
        currentPlayerName={currentPlayerName}
      />
      <div className="demo-panel-scroll">
        <div className="demo-tile-slot">
          {step.name === "lay" ? (
            <PickedTilePicture pickedTile={step.pickedTile} />
          ) : (
            <DeployChoice playerName={currentPlayerName} onSkip={onSkip} />
          )}
        </div>
        <div className="demo-buttons">
          <button type="button" disabled={isDeployStep} onClick={onRotate}>
            Rotate
          </button>
          <button
            type="button"
            disabled={isDeployStep}
            onClick={onDrawAnotherTile}
          >
            Draw another tile
          </button>
        </div>
        <DemoLastScoring scoredFeatures={lastScoredFeatures} />
      </div>
    </div>
  );
}
