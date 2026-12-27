import type { HostileSegmentType } from "@dust-law/engine/src/tile.js";
import type { ReactNode } from "react";
import { DeadZoneDrawing } from "./dead-zone-drawing.js";
import { HostileDrawing } from "./hostile-drawing.js";
import { TILE_SIZE } from "./tile-geometry.js";
import {
  HOSTILE_LINE_WIDTH,
  HOSTILE_RADIUS,
  HOSTILE_SHADOW_OFFSET,
} from "./tile-sizes.js";

const HOSTILE_REACH =
  HOSTILE_RADIUS + Math.max(HOSTILE_LINE_WIDTH / 2, ...HOSTILE_SHADOW_OFFSET);

const HOSTILES: readonly {
  readonly type: HostileSegmentType;
  readonly name: string;
  readonly foundIn: string;
}[] = [
  { type: "bastion", name: "Gang stronghold", foundIn: "in a bastion" },
  { type: "road", name: "Raider camp", foundIn: "on a road" },
  { type: "wasteland", name: "Mutant warren", foundIn: "in a wasteland" },
];

function RulesPicture({
  start,
  size,
  children,
}: {
  // The x and the y of the drawing's top-left corner.
  readonly start: number;
  readonly size: number;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <svg
      viewBox={[start, start, size, size].join(" ")}
      className="rules-picture"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function HostilePictures(): ReactNode {
  return (
    <ul className="rules-hostiles">
      {HOSTILES.map(({ type, name, foundIn }) => (
        <li key={type} className="rules-picture-row" data-rules-hostile={type}>
          <RulesPicture start={-HOSTILE_REACH} size={2 * HOSTILE_REACH}>
            <HostileDrawing
              segmentType={type}
              placement={{ center: [0, 0], scale: 1 }}
            />
          </RulesPicture>
          <span>
            <strong>{name}:</strong> found {foundIn}.
          </span>
        </li>
      ))}
    </ul>
  );
}

export function DeadZonePicture(): ReactNode {
  return (
    <p className="rules-picture-row" data-rules-dead-zone>
      <RulesPicture start={0} size={TILE_SIZE}>
        <DeadZoneDrawing />
      </RulesPicture>
      <span>
        <strong>Dead zone:</strong> an empty space that shows as irradiated
        ground. No tile in the game fits with the tiles around it, so no tile
        can ever be laid there.
      </span>
    </p>
  );
}
