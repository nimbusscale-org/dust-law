import type { ReactNode } from "react";
import { TilePicture } from "./tile-picture.js";
import type { ShownGame } from "./shown-game.js";

export function Hand({
  game: { gameView, pickedTile, offersChoices },
  onChooseHandTile,
}: {
  readonly game: ShownGame;
  readonly onChooseHandTile: (handIndex: number) => void;
}): ReactNode {
  const { step } = gameView;
  const isDiscarding = offersChoices && step.name === "discard";
  const isLaying = offersChoices && step.name === "lay";
  const handTiles = gameView.hand.map((tile, handIndex) => ({
    tile,
    handIndex,
  }));
  return (
    <div className="hand">
      {handTiles.map(({ tile, handIndex }) => (
        <button
          key={handIndex}
          type="button"
          data-hand-tile={handIndex}
          aria-label={`${isDiscarding ? "Discard tile" : "Tile"} ${String(handIndex + 1)}`}
          aria-pressed={
            isLaying ? handIndex === pickedTile?.handIndex : undefined
          }
          disabled={!isLaying && !isDiscarding}
          onClick={() => {
            onChooseHandTile(handIndex);
          }}
        >
          <TilePicture tile={tile} />
        </button>
      ))}
    </div>
  );
}
