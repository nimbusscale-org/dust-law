import type { Tile } from "@dust-law/engine/src/tile.js";
import type { ReactNode } from "react";
import { TileDrawing } from "./tile-drawing.js";
import { TILE_SIZE } from "./tile-geometry.js";

const PICTURE_SEED = 1;

export function DemoTilePicture({ tile }: { readonly tile: Tile }): ReactNode {
  return (
    <svg
      viewBox={`0 0 ${String(TILE_SIZE)} ${String(TILE_SIZE)}`}
      className="demo-tile-picture"
      aria-hidden
    >
      <TileDrawing tile={tile} seed={PICTURE_SEED} />
    </svg>
  );
}
