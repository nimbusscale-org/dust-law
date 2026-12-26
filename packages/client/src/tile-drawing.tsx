import type { Tile } from "@dust-law/engine/src/tile.js";
import type { ReactNode } from "react";
import { BastionFloors, BastionWalls } from "./bastion-drawing.js";
import { HostileDrawing } from "./hostile-drawing.js";
import { placeHostile } from "./hostile-placement.js";
import { OutpostDrawing } from "./outpost-drawing.js";
import {
  GateDrawing,
  Junction,
  RoadShoulders,
  RoadSurfaces,
} from "./road-drawing.js";
import { Rooftops, SandScatter } from "./scatter-drawing.js";
import type { Placement } from "./segment-spots.js";
import { TILE_COLORS } from "./tile-colors.js";
import { formatPoint, TILE_SIZE } from "./tile-geometry.js";
import { layOutTile, type TileLayout } from "./tile-layout.js";
import { scatterOnTile } from "./tile-scatter.js";

const BORDER_WIDTH = 0.8;

function Terrain({
  layout,
  hostilePlacement,
  seed,
}: {
  readonly layout: TileLayout;
  readonly hostilePlacement: Placement | undefined;
  readonly seed: number;
}): ReactNode {
  const { bastions, walls, roads, hasJunction } = layout;
  const { rooftops, ...sandScatter } = scatterOnTile(
    layout,
    hostilePlacement?.center,
    seed,
  );
  const gates = roads.flatMap(({ gate }) => gate ?? []);
  return (
    <>
      <SandScatter {...sandScatter} />
      <RoadShoulders roads={roads} />
      <BastionFloors bastions={bastions} />
      <RoadSurfaces roads={roads} />
      {hasJunction && <Junction />}
      <Rooftops rooftops={rooftops} />
      <BastionWalls walls={walls} gates={gates} />
      {gates.map((gate) => (
        <GateDrawing key={formatPoint(gate.position)} {...gate} />
      ))}
    </>
  );
}

function TileBorder(): ReactNode {
  return (
    <rect
      x={BORDER_WIDTH / 2}
      y={BORDER_WIDTH / 2}
      width={TILE_SIZE - BORDER_WIDTH}
      height={TILE_SIZE - BORDER_WIDTH}
      fill="none"
      stroke={TILE_COLORS.shadow}
      strokeWidth={BORDER_WIDTH}
      opacity={0.35}
    />
  );
}

// Meets TD-123-1.
export function TileDrawing({
  tile,
  seed,
}: {
  readonly tile: Tile;
  readonly seed: number;
}): ReactNode {
  const { hostileSegment } = tile;
  const layout = layOutTile(tile);
  const hostilePlacement =
    hostileSegment && placeHostile(hostileSegment, tile, layout);
  return (
    <g>
      {/* A nested svg clips the tile to its square. A clipPath would need an ID that no other tile
          on the page has, and the same tile and seed have to give the same markup. */}
      <svg width={TILE_SIZE} height={TILE_SIZE} overflow="hidden">
        <rect width={TILE_SIZE} height={TILE_SIZE} fill={TILE_COLORS.sand} />
        {tile.hasOutpost ? (
          <OutpostDrawing />
        ) : (
          <Terrain
            layout={layout}
            hostilePlacement={hostilePlacement}
            seed={seed}
          />
        )}
        {hostileSegment && hostilePlacement && (
          <HostileDrawing
            segmentType={hostileSegment.type}
            placement={hostilePlacement}
          />
        )}
        <TileBorder />
      </svg>
    </g>
  );
}
