import { spaceKey } from "@dust-law/engine/src/board.js";
import type { EnforcerSegment } from "@dust-law/engine/src/game-state.js";

export function segmentName({ space, type, index }: EnforcerSegment): string {
  const place = type === "outpost" ? type : `${type}-${String(index)}`;
  return `${spaceKey(space)} ${place}`;
}
