import type { Discard } from "@dust-law/engine/src/game-state.js";
import type { ReactNode } from "react";
import { DemoPlayerName } from "./demo-player-name.js";
import { DemoTilePicture } from "./demo-tile-picture.js";

// Meets FR-48.
export function DemoLastDiscard({
  discard: { playerId, tile },
}: {
  readonly discard: Discard;
}): ReactNode {
  return (
    <div className="demo-last-discard" data-last-discard={playerId}>
      <DemoTilePicture tile={tile} />
      <div>
        <DemoPlayerName name={playerId} /> discarded this tile
      </div>
    </div>
  );
}
