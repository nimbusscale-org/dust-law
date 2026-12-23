import { TILE_CENTER, TILE_SIZE, type Point } from "./tile-geometry.js";

// The part of the board in view, in the board's units. It's a square, so it needs no change when the
// board's shape on the page changes, such as when an iPad is turned. An svg shows the whole square,
// and more of the board on either side of it.
export interface ViewBox {
  readonly middle: Point;
  readonly size: number;
}

// Where the board is on the page, in pixels.
export type PageBox = Pick<DOMRect, "left" | "top" | "width" | "height">;

export interface Movement {
  // The point of the board under `from` on the page moves to `to`.
  readonly from: Point;
  readonly to: Point;
  // Above 1 zooms in.
  readonly zoom: number;
}

// Meets FR-94.
export const OPENING_VIEW_BOX: ViewBox = {
  middle: TILE_CENTER,
  size: 7 * TILE_SIZE,
};

const SMALLEST_SIZE = 2 * TILE_SIZE;
// Fits the longest line of tiles that FR-11 and FR-105 allow, so a player can always see the whole
// board.
const LARGEST_SIZE = 210 * TILE_SIZE;

export function middleOfPageBox(pageBox: PageBox): Point {
  return [pageBox.left + pageBox.width / 2, pageBox.top + pageBox.height / 2];
}

export function moveViewBox(
  { middle, size }: ViewBox,
  { from, to, zoom }: Movement,
  pageBox: PageBox,
): ViewBox {
  const newSize = Math.min(Math.max(size / zoom, SMALLEST_SIZE), LARGEST_SIZE);
  const pixels = Math.min(pageBox.width, pageBox.height);
  if (pixels === 0) {
    return { middle, size: newSize };
  }
  const pageMiddle = middleOfPageBox(pageBox);
  const newMiddle = (axis: 0 | 1): number =>
    middle[axis] +
    ((from[axis] - pageMiddle[axis]) * size) / pixels -
    ((to[axis] - pageMiddle[axis]) * newSize) / pixels;
  return { middle: [newMiddle(0), newMiddle(1)], size: newSize };
}

export function formatViewBox({ middle: [x, y], size }: ViewBox): string {
  return [x - size / 2, y - size / 2, size, size].join(" ");
}
