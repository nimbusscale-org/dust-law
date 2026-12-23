import type { ReactNode } from "react";
import { TILE_COLORS } from "./tile-colors.js";
import { formatPoint, type Point } from "./tile-geometry.js";

const FENCE = "M32 6L68 6L94 32L94 68L68 94L32 94L6 68L6 32Z";
const HUT_CORNERS: readonly Point[] = [
  [17, 36],
  [70, 69],
  [68, 17],
];

function Grounds(): ReactNode {
  return (
    <>
      <path
        d="M30 0L70 0L100 30L100 70L70 100L30 100L0 70L0 30Z"
        fill={TILE_COLORS.clearedGround}
      />
      <path
        d={FENCE}
        transform="translate(1.2 1.8)"
        fill="none"
        stroke={TILE_COLORS.shadow}
        strokeWidth={3.4}
        opacity={0.35}
      />
      <path
        d={FENCE}
        fill={TILE_COLORS.outpostFloor}
        stroke={TILE_COLORS.wallBase}
        strokeWidth={3}
      />
      <path
        d={FENCE}
        fill="none"
        stroke={TILE_COLORS.towerTop}
        strokeDasharray="2 4"
      />
    </>
  );
}

function LandingPad(): ReactNode {
  return (
    <>
      <circle cx={53} cy={54} r={24} fill={TILE_COLORS.shadow} opacity={0.33} />
      <circle
        cx={50}
        cy={50}
        r={24}
        fill={TILE_COLORS.landingPad}
        stroke={TILE_COLORS.wallBase}
        strokeWidth={2}
      />
      <circle
        cx={50}
        cy={50}
        r={19}
        fill="none"
        stroke={TILE_COLORS.roadMarking}
        strokeWidth={1.2}
      />
    </>
  );
}

function Hut({ corner }: { readonly corner: Point }): ReactNode {
  return (
    <g transform={`translate(${formatPoint(corner)})`}>
      <rect
        x={2}
        y={2}
        width={13}
        height={12}
        fill={TILE_COLORS.shadow}
        opacity={0.4}
      />
      <rect y={8} width={13} height={4} fill={TILE_COLORS.hutFront} />
      <rect width={13} height={9} fill={TILE_COLORS.hutRoof} />
      <rect
        x={1.3}
        y={1.3}
        width={10.4}
        height={6.4}
        fill="none"
        stroke={TILE_COLORS.hutFront}
        strokeWidth={0.7}
      />
    </g>
  );
}

function Dish(): ReactNode {
  return (
    <>
      <circle
        cx={52.5}
        cy={53}
        r={12}
        fill={TILE_COLORS.shadow}
        opacity={0.4}
      />
      <g stroke={TILE_COLORS.wallBase}>
        <circle
          cx={50}
          cy={50}
          r={12}
          fill={TILE_COLORS.dish}
          strokeWidth={1.6}
        />
        <path d="M50 50L58.4 41.6" strokeWidth={2} />
      </g>
      <circle cx={50} cy={50} r={7} fill={TILE_COLORS.dishCenter} />
      <circle
        cx={58.4}
        cy={41.6}
        r={2.6}
        fill={TILE_COLORS.dishTip}
        stroke={TILE_COLORS.wallBase}
      />
    </>
  );
}

export function OutpostDrawing(): ReactNode {
  return (
    <g data-segment="outpost">
      <Grounds />
      <LandingPad />
      {HUT_CORNERS.map((corner) => (
        <Hut key={formatPoint(corner)} corner={corner} />
      ))}
      <Dish />
    </g>
  );
}
