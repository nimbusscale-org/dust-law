import { rotateTile } from "@dust-law/engine/src/rotation.js";
import type { ReactNode } from "react";
import type { PickedTile } from "./picked-tile.js";
import { TileDrawing } from "./tile-drawing.js";
import { TILE_SIZE } from "./tile-geometry.js";

const PICTURE_SEED = 1;

export function DemoPanel({
  pickedTile,
  onRotate,
  onDrawAnotherTile,
}: {
  readonly pickedTile: PickedTile;
  readonly onRotate: () => void;
  readonly onDrawAnotherTile: () => void;
}): ReactNode {
  return (
    <div className="demo-panel">
      <div data-picked-tile>
        <svg
          viewBox={`0 0 ${String(TILE_SIZE)} ${String(TILE_SIZE)}`}
          className="demo-tile-picture"
          aria-hidden
        >
          <TileDrawing
            tile={rotateTile(pickedTile.tile, pickedTile.rotation)}
            seed={PICTURE_SEED}
          />
        </svg>
      </div>
      <div className="demo-buttons">
        <button type="button" onClick={onRotate}>
          Rotate
        </button>
        <button type="button" onClick={onDrawAnotherTile}>
          Draw another tile
        </button>
      </div>
    </div>
  );
}
