import { rotateTile } from "@dust-law/engine/src/rotation.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { HostileSegmentType, Tile } from "@dust-law/engine/src/tile.js";
import { memo, type ReactNode } from "react";
import {
  canCarryHostile,
  pickShape,
  rotatePickedTile,
  unrotatedTile,
  type PickedTile,
} from "./picked-tile.js";
import { TileDrawing } from "./tile-drawing.js";
import { TILE_SIZE } from "./tile-geometry.js";

const PICTURE_SEED = 1;

const HOSTILE_CHOICES: readonly {
  readonly name: string;
  readonly hostileType: HostileSegmentType | undefined;
}[] = [
  { name: "No hostile", hostileType: undefined },
  { name: "Gang stronghold", hostileType: "bastion" },
  { name: "Raider camp", hostileType: "road" },
  { name: "Mutant warren", hostileType: "wasteland" },
];

interface PanelProps {
  readonly pickedTile: PickedTile | undefined;
  readonly onChange: (pickedTile: PickedTile) => void;
}

// Memoized so that a change to the picked tile doesn't draw every shape again.
const TilePicture = memo(function TilePicture({
  tile,
}: {
  readonly tile: Tile;
}): ReactNode {
  return (
    <svg
      viewBox={`0 0 ${String(TILE_SIZE)} ${String(TILE_SIZE)}`}
      className="demo-tile-picture"
      aria-hidden
    >
      <TileDrawing tile={tile} seed={PICTURE_SEED} />
    </svg>
  );
});

function HostileButtons({ pickedTile, onChange }: PanelProps): ReactNode {
  return (
    <div className="demo-hostile-buttons">
      {HOSTILE_CHOICES.map(({ name, hostileType }) => (
        <button
          key={name}
          type="button"
          aria-pressed={
            pickedTile !== undefined && pickedTile.hostileType === hostileType
          }
          disabled={
            pickedTile === undefined ||
            (hostileType !== undefined &&
              !canCarryHostile(pickedTile.shape.tile, hostileType))
          }
          onClick={() => {
            if (pickedTile !== undefined) {
              onChange({ ...pickedTile, hostileType });
            }
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function PickedTileControls({ pickedTile, onChange }: PanelProps): ReactNode {
  return (
    <div className="demo-picked-tile-controls">
      <div data-picked-tile className="demo-picked-tile">
        {pickedTile === undefined ? (
          "Pick a tile below"
        ) : (
          <TilePicture
            tile={rotateTile(unrotatedTile(pickedTile), pickedTile.rotation)}
          />
        )}
      </div>
      <button
        type="button"
        disabled={pickedTile === undefined}
        onClick={() => {
          if (pickedTile !== undefined) {
            onChange(rotatePickedTile(pickedTile));
          }
        }}
      >
        Rotate
      </button>
      <HostileButtons pickedTile={pickedTile} onChange={onChange} />
    </div>
  );
}

function ShapeButtons({ pickedTile, onChange }: PanelProps): ReactNode {
  return (
    <div className="demo-shape-buttons">
      {shapeCatalog.shapes.map((shape) => (
        <button
          key={shape.id}
          type="button"
          aria-pressed={pickedTile?.shape.id === shape.id}
          onClick={() => {
            onChange(pickShape(shape));
          }}
        >
          <TilePicture tile={shape.tile} />
          {shape.id}
        </button>
      ))}
    </div>
  );
}

export function DemoPanel({ pickedTile, onChange }: PanelProps): ReactNode {
  return (
    <div className="demo-panel">
      <PickedTileControls pickedTile={pickedTile} onChange={onChange} />
      <ShapeButtons pickedTile={pickedTile} onChange={onChange} />
    </div>
  );
}
