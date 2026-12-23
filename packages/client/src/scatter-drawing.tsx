import type { ReactNode } from "react";
import { TILE_COLORS } from "./tile-colors.js";
import {
  formatNumber,
  formatPoint,
  polygonPath,
  type Point,
} from "./tile-geometry.js";
import type { Dune, Rock, Rooftop, Scatter } from "./tile-scatter.js";
import { ROCK_SHADOW_OFFSET, ROOFTOP_SHADOW_OFFSET } from "./tile-sizes.js";

const DUNE_HEIGHT = 4;
const DUNE_THICKNESS = 1.4;

function moveTo(center: Point): string {
  return `translate(${formatPoint(center)})`;
}

function DuneDrawing({ center, width }: Dune): ReactNode {
  const left = formatNumber(-width / 2);
  const right = formatNumber(width / 2);
  const base = DUNE_HEIGHT / 2;
  // A quadratic curve rises half as high as its control point.
  const crest = `M${left} ${String(base)}Q0 ${String(base - 2 * DUNE_HEIGHT)} ${right} ${String(base)}`;
  const underside = `Q0 ${String(base - 2 * (DUNE_HEIGHT - DUNE_THICKNESS))} ${left} ${String(base)}Z`;
  return (
    <g transform={moveTo(center)}>
      <path d={crest + underside} fill={TILE_COLORS.duneShade} />
      <path d={crest} fill="none" stroke={TILE_COLORS.duneCrest} />
    </g>
  );
}

function RockDrawing({ center, corners }: Rock): ReactNode {
  const outline = polygonPath(corners);
  return (
    <g transform={moveTo(center)}>
      <path
        d={outline}
        transform={moveTo(ROCK_SHADOW_OFFSET)}
        fill={TILE_COLORS.shadow}
        opacity={0.35}
      />
      <path d={outline} fill={TILE_COLORS.rock} />
      <path
        d={outline}
        transform="translate(-0.3 -0.6) scale(0.6)"
        fill={TILE_COLORS.rockTop}
      />
    </g>
  );
}

function ScrubDrawing({ center }: { readonly center: Point }): ReactNode {
  return (
    <path
      transform={moveTo(center)}
      d="M0 2.5L-2.8 -1.5M0 2.5L0 -2.5M0 2.5L2.8 -1.5"
      stroke={TILE_COLORS.scrub}
      strokeWidth={1.3}
    />
  );
}

function RooftopDrawing({
  center: [x, y],
  width,
  roofDepth,
  frontHeight,
  colors,
  hasVent,
}: Rooftop): ReactNode {
  const height = roofDepth + frontHeight;
  return (
    <g transform={moveTo([x - width / 2, y - height / 2])}>
      <rect
        x={ROOFTOP_SHADOW_OFFSET}
        y={ROOFTOP_SHADOW_OFFSET}
        width={formatNumber(width)}
        height={formatNumber(height)}
        fill={TILE_COLORS.shadow}
        opacity={0.24}
      />
      <rect
        width={formatNumber(width)}
        height={formatNumber(height)}
        fill={colors.front}
      />
      <rect
        width={formatNumber(width)}
        height={formatNumber(roofDepth)}
        fill={colors.roof}
      />
      <rect
        x={1.3}
        y={1.3}
        width={formatNumber(width - 2.6)}
        height={formatNumber(roofDepth - 2.6)}
        fill="none"
        stroke={colors.front}
        strokeWidth={0.7}
      />
      {hasVent && (
        <rect
          x={formatNumber(width - 4.6)}
          y={2.6}
          width={2}
          height={2}
          fill={colors.front}
        />
      )}
    </g>
  );
}

export function SandScatter({
  dunes,
  rocks,
  scrubs,
}: Pick<Scatter, "dunes" | "rocks" | "scrubs">): ReactNode {
  return (
    <>
      {dunes.map((dune) => (
        <DuneDrawing key={formatPoint(dune.center)} {...dune} />
      ))}
      {rocks.map((rock) => (
        <RockDrawing key={formatPoint(rock.center)} {...rock} />
      ))}
      {scrubs.map((center) => (
        <ScrubDrawing key={formatPoint(center)} center={center} />
      ))}
    </>
  );
}

export function Rooftops({ rooftops }: Pick<Scatter, "rooftops">): ReactNode {
  return rooftops.map((rooftop) => (
    <RooftopDrawing key={formatPoint(rooftop.center)} {...rooftop} />
  ));
}
