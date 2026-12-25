import type { Discard } from "@dust-law/engine/src/game-state.js";
import type { ReactNode } from "react";
import { PlayerName } from "./player-name.js";
import { TilePicture } from "./tile-picture.js";

// Meets FR-48.
export function LastDiscard({
  discard: { playerId, tile },
}: {
  readonly discard: Discard;
}): ReactNode {
  return (
    <div className="last-discard" data-last-discard={playerId}>
      <TilePicture tile={tile} />
      <div>
        <PlayerName name={playerId} /> discarded this tile
      </div>
    </div>
  );
}
