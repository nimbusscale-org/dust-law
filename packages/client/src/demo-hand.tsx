import type { GameState } from "@dust-law/engine/src/game-state.js";
import type { ReactNode } from "react";
import { DemoTilePicture } from "./demo-tile-picture.js";
import { currentHand } from "./picked-tile.js";

export function DemoHand({
  gameState,
  pickedHandIndex,
  onChooseHandTile,
}: {
  readonly gameState: GameState;
  readonly pickedHandIndex: number | undefined;
  readonly onChooseHandTile: (handIndex: number) => void;
}): ReactNode {
  const { step } = gameState;
  const handTiles = currentHand(gameState).map((tile, handIndex) => ({
    tile,
    handIndex,
  }));
  return (
    <div className="demo-hand">
      {handTiles.map(({ tile, handIndex }) => (
        <button
          key={handIndex}
          type="button"
          data-hand-tile={handIndex}
          aria-label={`${step.name === "discard" ? "Discard tile" : "Tile"} ${String(handIndex + 1)}`}
          aria-pressed={
            step.name === "lay" ? handIndex === pickedHandIndex : undefined
          }
          disabled={step.name !== "lay" && step.name !== "discard"}
          onClick={() => {
            onChooseHandTile(handIndex);
          }}
        >
          <DemoTilePicture tile={tile} />
        </button>
      ))}
    </div>
  );
}
