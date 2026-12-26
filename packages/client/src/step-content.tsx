import { askedPlayerId } from "@dust-law/engine/src/engine.js";
import type { GameStep } from "@dust-law/engine/src/game-state.js";
import type { GarrisonChoice as AskedGarrisonChoice } from "@dust-law/engine/src/garrison.js";
import { rotateTile } from "@dust-law/engine/src/rotation.js";
import type { ReactNode } from "react";
import { EndScreen } from "./end-screen.js";
import { PlayerName } from "./player-name.js";
import { TilePicture } from "./tile-picture.js";
import type { PickedTile } from "./picked-tile.js";
import type { ShownGame } from "./shown-game.js";

function PickedTilePicture({
  pickedTile: { tile, rotation },
}: {
  readonly pickedTile: PickedTile;
}): ReactNode {
  return (
    <div data-picked-tile>
      <TilePicture tile={rotateTile(tile, rotation)} />
    </div>
  );
}

// Meets FR-46.
function StuckHand({ playerName }: { readonly playerName: string }): ReactNode {
  return (
    <div className="step-choice">
      <p data-stuck-hand={playerName}>
        <PlayerName name={playerName} />, no tile fits. Tap one to discard it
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
    <div className="step-choice">
      <p>
        <PlayerName name={playerName} />, tap a marker to deploy
      </p>
      <button type="button" onClick={onSkip}>
        Skip
      </button>
    </div>
  );
}

function GarrisonChoice({
  choice: { playerId, enforcerSegments },
  onLeaveNoGarrison,
}: {
  readonly choice: AskedGarrisonChoice;
  readonly onLeaveNoGarrison: () => void;
}): ReactNode {
  const isOnOutpost = enforcerSegments.some(({ type }) => type === "outpost");
  return (
    <div className="step-choice">
      <p data-garrison-asked={playerId}>
        <PlayerName name={playerId} />, tap a {isOnOutpost ? "warden" : "judge"}{" "}
        to leave
      </p>
      <button type="button" onClick={onLeaveNoGarrison}>
        No garrison
      </button>
    </div>
  );
}

function Waiting({ playerName }: { readonly playerName: string }): ReactNode {
  return (
    <div className="step-choice">
      <p>
        Waiting for <PlayerName name={playerName} />
      </p>
    </div>
  );
}

function Choice({
  game: { gameView, pickedTile, offersChoices },
  step,
  onSkip,
  onLeaveNoGarrison,
}: {
  readonly game: ShownGame;
  readonly step: Exclude<GameStep, { readonly name: "ended" }>;
  readonly onSkip: () => void;
  readonly onLeaveNoGarrison: () => void;
}): ReactNode {
  const { currentPlayerId } = gameView;
  if (!offersChoices) {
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
        .map((choice) => (
          <GarrisonChoice
            key={choice.playerId}
            choice={choice}
            onLeaveNoGarrison={onLeaveNoGarrison}
          />
        ));
  }
}

export function StepContent({
  game,
  onSkip,
  onLeaveNoGarrison,
}: {
  readonly game: ShownGame;
  readonly onSkip: () => void;
  readonly onLeaveNoGarrison: () => void;
}): ReactNode {
  const { gameView } = game;
  const { step } = gameView;
  return step.name === "ended" ? (
    <EndScreen gameView={gameView} winnerNames={step.winnerIds} />
  ) : (
    <div className="tile-slot">
      <Choice
        game={game}
        step={step}
        onSkip={onSkip}
        onLeaveNoGarrison={onLeaveNoGarrison}
      />
    </div>
  );
}
