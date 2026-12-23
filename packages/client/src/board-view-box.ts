import {
  distanceBetween,
  TILE_CENTER,
  TILE_SIZE,
  type Point,
} from "./tile-geometry.js";

// A square of the board that's always wholly in view, `size` wide and high. An svg fits the square in
// any shape of element, and shows more of the board beside it when the element isn't square. So the
// view needs no change when the element's size changes.
export interface BoardViewBox {
  readonly middle: Point;
  readonly size: number;
}

export interface ViewMove {
  // Each is a point of the element, as fromElementMiddle gives it. What's at `from` ends up at `to`.
  readonly from: Point;
  readonly to: Point;
  // More than 1 zooms in, and less than 1 zooms out.
  readonly zoom: number;
}

// Centered on the start tile's space (TD-66-1). Meets FR-94.
export const OPENING_VIEW_BOX: BoardViewBox = {
  middle: TILE_CENTER,
  size: 6 * TILE_SIZE,
};

const SMALLEST_SIZE = 2 * TILE_SIZE;
// Room for a row of the most tiles that FR-11 and FR-13 allow, with the start tile.
const LARGEST_SIZE = (5 * 40 + 1) * TILE_SIZE;

// Measured in lengths of the element's shorter side, which is how much of the page the view's square
// takes up.
export function fromElementMiddle(
  [clientX, clientY]: Point,
  { left, top, width, height }: DOMRect,
): Point {
  const shorterSide = Math.min(width, height);
  if (shorterSide === 0) {
    return [0, 0];
  }
  return [
    (clientX - left - width / 2) / shorterSide,
    (clientY - top - height / 2) / shorterSide,
  ];
}

export function moveViewBox(
  { middle, size }: BoardViewBox,
  { from, to, zoom }: ViewMove,
): BoardViewBox {
  const nextSize = Math.min(Math.max(size / zoom, SMALLEST_SIZE), LARGEST_SIZE);
  return {
    middle: [
      middle[0] + from[0] * size - to[0] * nextSize,
      middle[1] + from[1] * size - to[1] * nextSize,
    ],
    size: nextSize,
  };
}

// Any finger after the second changes nothing.
function middleAndSpread([first, second]: readonly Point[]) {
  if (first === undefined || second === undefined) {
    return { middle: first ?? TILE_CENTER, spread: 0 };
  }
  const middle: Point = [
    (first[0] + second[0]) / 2,
    (first[1] + second[1]) / 2,
  ];
  return { middle, spread: distanceBetween(first, second) };
}

// `before` and `after` hold the same pointers in the same sequence.
export function moveOfPointers(
  before: readonly Point[],
  after: readonly Point[],
  elementBox: DOMRect,
): ViewMove {
  const start = middleAndSpread(before);
  const end = middleAndSpread(after);
  return {
    from: fromElementMiddle(start.middle, elementBox),
    to: fromElementMiddle(end.middle, elementBox),
    // One pointer has no spread, and neither do two at the same point.
    zoom: start.spread > 0 && end.spread > 0 ? end.spread / start.spread : 1,
  };
}

export function formatViewBox({ middle, size }: BoardViewBox): string {
  return [middle[0] - size / 2, middle[1] - size / 2, size, size].join(" ");
}
