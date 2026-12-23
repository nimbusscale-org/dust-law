import { spaceKey, tileAt, type Board } from "@dust-law/engine/src/board.js";
import type { EnforcerSegment } from "@dust-law/engine/src/game-state.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { memo, type ReactNode } from "react";
import {
  EDGE_WIDTH,
  ENFORCER_REACH,
  FIGURE_PATH,
  GARRISON_MARK_LINE_WIDTH,
  GARRISON_MARK_PATH,
  OUTLINE_WIDTH,
  VISOR_PATH,
} from "./enforcer-figure.js";
import { placeEnforcer } from "./enforcer-placement.js";
import { segmentName } from "./segment-name.js";
import { BOARD_COLORS, ENFORCER_COLORS } from "./tile-colors.js";
import { formatNumber, formatPoint, TILE_SIZE } from "./tile-geometry.js";

export interface BoardEnforcer {
  readonly segment: EnforcerSegment;
  // A CSS color.
  readonly color: string;
  readonly isGarrison?: boolean;
}

const CHOICE_RING_WIDTH = 3;
const CHOICE_RING_EDGE_WIDTH = 1.2;
// The ring starts where the judge ends, so it covers none of it.
const CHOICE_RING_RADIUS =
  ENFORCER_REACH + CHOICE_RING_EDGE_WIDTH + CHOICE_RING_WIDTH / 2;

function laidTileOf(board: Board, { space }: EnforcerSegment): Tile {
  const tile = tileAt(board, space);
  if (tile === undefined) {
    throw new Error(`No tile is laid at ${spaceKey(space)}.`);
  }
  return tile;
}

function transformTo(segment: EnforcerSegment, tile: Tile): string {
  const { center, scale } = placeEnforcer(segment, tile);
  const middle = formatPoint([
    segment.space.x * TILE_SIZE + center[0],
    segment.space.y * TILE_SIZE + center[1],
  ]);
  return `translate(${middle}) scale(${formatNumber(scale)})`;
}

// The white outline with a dark edge around it makes the enforcer stand out on any tile in any
// player color.
function Outline(): ReactNode {
  return (
    <g fill="none" strokeLinejoin="round">
      <path
        d={FIGURE_PATH}
        stroke={ENFORCER_COLORS.edge}
        strokeWidth={2 * (OUTLINE_WIDTH + EDGE_WIDTH)}
      />
      <path
        d={FIGURE_PATH}
        stroke={ENFORCER_COLORS.outline}
        strokeWidth={2 * OUTLINE_WIDTH}
      />
    </g>
  );
}

function GarrisonMark(): ReactNode {
  return (
    <path
      d={GARRISON_MARK_PATH}
      fill={ENFORCER_COLORS.garrisonMark}
      stroke={ENFORCER_COLORS.edge}
      strokeWidth={GARRISON_MARK_LINE_WIDTH}
      strokeLinejoin="round"
    />
  );
}

// Memoized because working out where an enforcer stands is slow.
const Enforcer = memo(function Enforcer({
  segment,
  tile,
  color,
  isGarrison = false,
}: BoardEnforcer & { readonly tile: Tile }): ReactNode {
  return (
    <g
      data-enforcer={segmentName(segment)}
      data-garrison={isGarrison ? "" : undefined}
      transform={transformTo(segment, tile)}
    >
      <Outline />
      <path d={FIGURE_PATH} fill={color} />
      <path d={VISOR_PATH} fill={ENFORCER_COLORS.visor} />
      {isGarrison && <GarrisonMark />}
    </g>
  );
});

// Memoized because working out where its enforcer would stand is slow.
const DeployableSegment = memo(function DeployableSegment({
  segment,
  tile,
  onChooseSegment,
}: {
  readonly segment: EnforcerSegment;
  readonly tile: Tile;
  readonly onChooseSegment: ((segment: EnforcerSegment) => void) | undefined;
}): ReactNode {
  return (
    <g
      data-deployable-segment={segmentName(segment)}
      transform={transformTo(segment, tile)}
      strokeLinejoin="round"
      cursor="pointer"
      onClick={() => {
        onChooseSegment?.(segment);
      }}
    >
      <path
        d={FIGURE_PATH}
        stroke={BOARD_COLORS.highlightLine}
        strokeWidth={2 * (OUTLINE_WIDTH + EDGE_WIDTH)}
      />
      <path
        d={FIGURE_PATH}
        fill={BOARD_COLORS.highlight}
        stroke={BOARD_COLORS.highlight}
        strokeWidth={2 * OUTLINE_WIDTH}
      />
    </g>
  );
});

// Memoized because working out where its judge stands is slow.
const GarrisonChoice = memo(function GarrisonChoice({
  segment,
  tile,
  onChooseGarrison,
}: {
  readonly segment: EnforcerSegment;
  readonly tile: Tile;
  readonly onChooseGarrison: ((segment: EnforcerSegment) => void) | undefined;
}): ReactNode {
  return (
    <g
      data-garrison-choice={segmentName(segment)}
      transform={transformTo(segment, tile)}
      fill="none"
      // Otherwise a tap inside the ring misses it, since the ring has no fill.
      pointerEvents="all"
      cursor="pointer"
      onClick={() => {
        onChooseGarrison?.(segment);
      }}
    >
      <circle
        r={CHOICE_RING_RADIUS}
        stroke={BOARD_COLORS.highlightLine}
        strokeWidth={CHOICE_RING_WIDTH + 2 * CHOICE_RING_EDGE_WIDTH}
      />
      <circle
        r={CHOICE_RING_RADIUS}
        stroke={BOARD_COLORS.highlight}
        strokeWidth={CHOICE_RING_WIDTH}
      />
    </g>
  );
});

export function Enforcers({
  board,
  enforcers,
}: {
  readonly board: Board;
  readonly enforcers: readonly BoardEnforcer[];
}): ReactNode {
  return enforcers.map(({ segment, color, isGarrison = false }) => (
    <Enforcer
      key={segmentName(segment)}
      segment={segment}
      tile={laidTileOf(board, segment)}
      color={color}
      isGarrison={isGarrison}
    />
  ));
}

export function GarrisonChoices({
  board,
  segments,
  onChooseGarrison,
}: {
  readonly board: Board;
  readonly segments: readonly EnforcerSegment[];
  readonly onChooseGarrison: ((segment: EnforcerSegment) => void) | undefined;
}): ReactNode {
  return segments.map((segment) => (
    <GarrisonChoice
      key={segmentName(segment)}
      segment={segment}
      tile={laidTileOf(board, segment)}
      onChooseGarrison={onChooseGarrison}
    />
  ));
}

export function DeployableSegments({
  board,
  segments,
  onChooseSegment,
}: {
  readonly board: Board;
  readonly segments: readonly EnforcerSegment[];
  readonly onChooseSegment: ((segment: EnforcerSegment) => void) | undefined;
}): ReactNode {
  // Where two markers overlap, the one drawn last gets the tap. A road's marker drawn last could
  // cover the middle of a small marker beside the road.
  const roadsFirst = segments.toSorted(
    (one, other) => Number(other.type === "road") - Number(one.type === "road"),
  );
  return roadsFirst.map((segment) => (
    <DeployableSegment
      key={segmentName(segment)}
      segment={segment}
      tile={laidTileOf(board, segment)}
      onChooseSegment={onChooseSegment}
    />
  ));
}
