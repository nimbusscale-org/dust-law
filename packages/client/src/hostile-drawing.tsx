import type { HostileSegmentType } from "@dust-law/engine/src/tile.js";
import type { ReactNode } from "react";
import type { Placement } from "./segment-spots.js";
import { TILE_COLORS } from "./tile-colors.js";
import { formatNumber, formatPoint } from "./tile-geometry.js";
import {
  HOSTILE_LINE_WIDTH,
  HOSTILE_RADIUS,
  HOSTILE_SHADOW_OFFSET,
} from "./tile-sizes.js";

const RADIUS = String(HOSTILE_RADIUS);
const DIAMOND = `M0 -${RADIUS}L${RADIUS} 0L0 ${RADIUS}L-${RADIUS} 0Z`;

const SYMBOLS: Readonly<Record<HostileSegmentType, ReactNode>> = {
  bastion: (
    <>
      <path d="M-7 6L-7 -3L-4.5 -1L-4.5 -6L-1.5 -3L0 -8L1.5 -3L4.5 -6L4.5 -1L7 -3L7 6Z" />
      <path d="M-2 6L-2 2.5L2 2.5L2 6Z" fill={TILE_COLORS.hostile} />
    </>
  ),
  road: (
    <>
      <path d="M-8 6L-2.5 -5L3 6Z" />
      <path d="M1 6L4.5 -1L8 6Z" />
      <path d="M-4 6L-2.5 2L-1 6Z" fill={TILE_COLORS.hostile} />
    </>
  ),
  wasteland: (
    <>
      <path d="M-8 5.5C-8 -8 8 -8 8 5.5Z" />
      <g fill={TILE_COLORS.hostile}>
        <circle cx={-2.8} cy={0.5} r={1.6} />
        <circle cx={2.8} cy={0.5} r={1.6} />
      </g>
    </>
  ),
};

export function HostileDrawing({
  segmentType,
  placement: { center, scale },
}: {
  readonly segmentType: HostileSegmentType;
  readonly placement: Placement;
}): ReactNode {
  return (
    <g
      data-hostile={segmentType}
      transform={`translate(${formatPoint(center)}) scale(${formatNumber(scale)})`}
    >
      <path
        d={DIAMOND}
        transform={`translate(${formatPoint(HOSTILE_SHADOW_OFFSET)})`}
        fill={TILE_COLORS.shadow}
        opacity={0.45}
      />
      <path
        d={DIAMOND}
        fill={TILE_COLORS.hostile}
        stroke={TILE_COLORS.hostileSymbol}
        strokeWidth={HOSTILE_LINE_WIDTH}
        strokeLinejoin="round"
      />
      <g transform="scale(0.92)" fill={TILE_COLORS.hostileSymbol}>
        {SYMBOLS[segmentType]}
      </g>
    </g>
  );
}
