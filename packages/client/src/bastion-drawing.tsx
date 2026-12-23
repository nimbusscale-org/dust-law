import type { ReactNode } from "react";
import { outlinePath, type BastionOutline } from "./bastion-outline.js";
import { TILE_COLORS } from "./tile-colors.js";
import {
  curvePath,
  distanceToNearest,
  formatPoint,
  pointAtShareOfLength,
  type Curve,
  type Point,
} from "./tile-geometry.js";
import type { Gate } from "./tile-layout.js";
import { WALL_WIDTH } from "./tile-sizes.js";

const TOWER_SHARES_OF_LENGTH = [0.18, 0.5, 0.82];
const TOWER_SIZE = 9;
const TOWER_FROM_GATE = 12;

export function BastionFloors({
  bastions,
}: {
  readonly bastions: readonly BastionOutline[];
}): ReactNode {
  return bastions.map((outline, index) => {
    const path = outlinePath(outline);
    return (
      <path
        key={path}
        data-segment={`bastion-${String(index)}`}
        d={path}
        fill={TILE_COLORS.bastionFloor}
      />
    );
  });
}

function Wall({ path }: { readonly path: string }): ReactNode {
  return (
    <g fill="none">
      <path
        d={path}
        transform="translate(1.6 2.2)"
        stroke={TILE_COLORS.shadow}
        strokeWidth={7}
        opacity={0.4}
      />
      <path d={path} stroke={TILE_COLORS.wallBase} strokeWidth={WALL_WIDTH} />
      <path d={path} stroke={TILE_COLORS.wallTop} strokeWidth={3.6} />
    </g>
  );
}

function Tower({ center: [x, y] }: { readonly center: Point }): ReactNode {
  const corner: Point = [x - TOWER_SIZE / 2, y - TOWER_SIZE / 2];
  return (
    <g transform={`translate(${formatPoint(corner)})`}>
      <rect
        x={1.5}
        y={2.5}
        width={TOWER_SIZE}
        height={TOWER_SIZE}
        fill={TILE_COLORS.shadow}
        opacity={0.4}
      />
      <rect
        width={TOWER_SIZE}
        height={TOWER_SIZE}
        fill={TILE_COLORS.wallBase}
      />
      <rect x={1.2} y={1} width={6.6} height={6} fill={TILE_COLORS.towerTop} />
    </g>
  );
}

export function BastionWalls({
  walls,
  gates,
}: {
  readonly walls: readonly Curve[];
  readonly gates: readonly Gate[];
}): ReactNode {
  const paths = walls.map(curvePath);
  const gatePositions = gates.map(({ position }) => position);
  const towers = walls
    .flatMap((wall) =>
      TOWER_SHARES_OF_LENGTH.map((share) => pointAtShareOfLength(wall, share)),
    )
    .filter(
      (center) => distanceToNearest(center, gatePositions) >= TOWER_FROM_GATE,
    );
  return (
    <>
      {paths.map((path) => (
        <Wall key={path} path={path} />
      ))}
      {towers.map((center) => (
        <Tower key={formatPoint(center)} center={center} />
      ))}
    </>
  );
}
