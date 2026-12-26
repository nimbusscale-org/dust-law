import type { Board, Space } from "./board.js";
import { canLayTile, findSpacesBesideTiles, ROTATIONS } from "./placement.js";
import { shapeCatalog } from "./shape-catalog.js";

function canLayAnyShape(board: Board, space: Space): boolean {
  return shapeCatalog.shapes.some(({ tile }) =>
    ROTATIONS.some((rotation) => canLayTile(board, space, tile, rotation)),
  );
}

// Meets FR-123-1.
export function findDeadZones(board: Board): readonly Space[] {
  return findSpacesBesideTiles(board).filter(
    (space) => !canLayAnyShape(board, space),
  );
}
