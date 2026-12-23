import type { ReactNode } from "react";
import { TILE_COLORS } from "./tile-colors.js";
import {
  curvePath,
  formatNumber,
  formatPoint,
  TILE_CENTER,
} from "./tile-geometry.js";
import type { Gate, RoadLayout } from "./tile-layout.js";
import { JUNCTION_RADIUS, ROAD_WIDTH } from "./tile-sizes.js";

interface RoadsProps {
  readonly roads: readonly RoadLayout[];
}

export function RoadShoulders({ roads }: RoadsProps): ReactNode {
  return roads.map(({ centerLine }) => {
    const path = curvePath(centerLine);
    return (
      <path
        key={path}
        d={path}
        fill="none"
        stroke={TILE_COLORS.roadShoulder}
        strokeWidth={15}
      />
    );
  });
}

export function RoadSurfaces({ roads }: RoadsProps): ReactNode {
  const paths = roads.map(({ centerLine }) => curvePath(centerLine));
  return (
    <g fill="none">
      {paths.map((path, index) => (
        <path
          key={path}
          data-segment={`road-${String(index)}`}
          d={path}
          stroke={TILE_COLORS.roadSurface}
          strokeWidth={ROAD_WIDTH}
        />
      ))}
      {paths.map((path) => (
        <path
          key={path}
          d={path}
          stroke={TILE_COLORS.roadMarking}
          strokeWidth={1.1}
          strokeDasharray="5 4"
        />
      ))}
    </g>
  );
}

export function Junction(): ReactNode {
  const [x, y] = TILE_CENTER;
  return (
    <>
      <circle
        cx={x}
        cy={y}
        r={JUNCTION_RADIUS}
        fill={TILE_COLORS.roadSurface}
      />
      <circle
        cx={x}
        cy={y}
        r={5}
        fill={TILE_COLORS.sand}
        stroke={TILE_COLORS.roadMarking}
      />
    </>
  );
}

export function GateDrawing({ position, wallAngleDegrees }: Gate): ReactNode {
  return (
    <g
      transform={`translate(${formatPoint(position)}) rotate(${formatNumber(wallAngleDegrees)})`}
    >
      <rect
        x={-6}
        y={-4}
        width={12}
        height={8}
        fill={TILE_COLORS.roadSurface}
      />
      <rect
        x={-5.2}
        y={-1.4}
        width={10.4}
        height={2.8}
        fill={TILE_COLORS.gateDoor}
      />
      <g fill={TILE_COLORS.wallBase}>
        <rect x={-12} y={-5.5} width={7} height={11} />
        <rect x={5} y={-5.5} width={7} height={11} />
      </g>
      <g fill={TILE_COLORS.towerTop}>
        <rect x={-10.8} y={-4.3} width={4.6} height={8.6} />
        <rect x={6.2} y={-4.3} width={4.6} height={8.6} />
      </g>
    </g>
  );
}
