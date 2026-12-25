import { askedPlayerId } from "@dust-law/engine/src/engine.js";
import { rotateTile } from "@dust-law/engine/src/rotation.js";
import type { ReactNode } from "react";
import { DemoPlayerName } from "./demo-player-name.js";
import { DemoTilePicture } from "./demo-tile-picture.js";
import type { PickedTile } from "./picked-tile.js";
import type { ShownGame } from "./shown-game.js";

function PickedTilePicture({
  pickedTile: { tile, rotation },
}: {
  readonly pickedTile: PickedTile;
}): ReactNode {
  return (
    <div data-picked-tile>
      <DemoTilePicture tile={rotateTile(tile, rotation)} />
    </div>
  );
}

// Meets FR-46.
function StuckHand({ playerName }: { readonly playerName: string }): ReactNode {
  return (
    <div className="demo-choice">
      <p data-stuck-hand={playerName}>
        <DemoPlayerName name={playerName} />, no tile fits. Tap one to discard
        it
      </p>
    </div>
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

function Waiting({ playerName }: { readonly playerName: string }): ReactNode {
  return (
    <div className="demo-choice">
      <p>
        Waiting for <DemoPlayerName name={playerName} />
      </p>
    </div>
  );
}

// Meets FR-91.
function Winners({
  winnerNames,
}: {
  readonly winnerNames: readonly string[];
}): ReactNode {
  return (
    <div className="demo-choice">
      {winnerNames.map((name) => (
        <p key={name} data-winner={name}>
          <DemoPlayerName name={name} /> wins
        </p>
      ))}
    </div>
  );
}

export function DemoStepContent({
  game: { gameView, pickedTile, offersChoices },
  onSkip,
  onLeaveNoGarrison,
}: {
  readonly game: ShownGame;
  readonly onSkip: () => void;
  readonly onLeaveNoGarrison: () => void;
}): ReactNode {
  const { step, currentPlayerId } = gameView;
  if (!offersChoices && step.name !== "ended") {
    return <Waiting playerName={askedPlayerId(gameView)} />;
  }
  switch (step.name) {
    case "lay":
      return pickedTile && <PickedTilePicture pickedTile={pickedTile} />;
    case "discard":
      return <StuckHand playerName={currentPlayerId} />;
    case "deploy":
      return <DeployChoice playerName={currentPlayerId} onSkip={onSkip} />;
    case "garrison":
      return step.choices
        .slice(0, 1)
        .map(({ playerId }) => (
          <GarrisonChoice
            key={playerId}
            playerName={playerId}
            onLeaveNoGarrison={onLeaveNoGarrison}
          />
        ));
    case "ended":
      return <Winners winnerNames={step.winnerIds} />;
  }
}
