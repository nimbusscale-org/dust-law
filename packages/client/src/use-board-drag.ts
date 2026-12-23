import { useRef, type MouseEvent, type PointerEvent } from "react";
import type { Movement } from "./board-view-box.js";
import { distanceBetween, type Point } from "./tile-geometry.js";

// In pixels. A finger or a mouse seldom stays quite still during a tap or a click.
const LEAST_DRAG_DISTANCE = 5;

interface Drag {
  // Where each pointer that's down was last followed to, by its pointerId.
  readonly pointers: Map<number, Point>;
  hasMovedBoard: boolean;
}

export interface BoardDrag {
  readonly isPointerDown: () => boolean;
  readonly handlers: {
    readonly onPointerDown: (event: PointerEvent<SVGSVGElement>) => void;
    readonly onPointerMove: (event: PointerEvent<SVGSVGElement>) => void;
    readonly onPointerUp: (event: PointerEvent<SVGSVGElement>) => void;
    readonly onPointerCancel: (event: PointerEvent<SVGSVGElement>) => void;
    readonly onClickCapture: (event: MouseEvent<SVGSVGElement>) => void;
  };
}

function middleOf(points: readonly Point[]): Point {
  const mean = (axis: 0 | 1): number =>
    points.reduce((sum, point) => sum + point[axis], 0) / points.length;
  return [mean(0), mean(1)];
}

// How far apart the points are. It's at least 1, even for a single point, so one spread can always be
// divided by another.
function spreadOf(points: readonly Point[]): number {
  const middle = middleOf(points);
  const distances = points.map((point) => distanceBetween(point, middle));
  return Math.max(1, ...distances);
}

function movementBetween(
  before: readonly Point[],
  after: readonly Point[],
): Movement {
  return {
    from: middleOf(before),
    to: middleOf(after),
    zoom: spreadOf(after) / spreadOf(before),
  };
}

function startPointer(
  { pointers, ...drag }: Drag,
  event: PointerEvent<SVGSVGElement>,
): Drag {
  // A primary pointer goes down only when no other of its type is, so any pointer left here is one
  // whose pointerup never reached the board.
  const isFirst = event.isPrimary || pointers.size === 0;
  const others = isFirst ? [] : pointers;
  return {
    pointers: new Map([
      ...others,
      [event.pointerId, [event.clientX, event.clientY]],
    ]),
    hasMovedBoard: isFirst ? false : drag.hasMovedBoard || pointers.size > 0,
  };
}

function followPointer(
  drag: Drag,
  event: PointerEvent<SVGSVGElement>,
): Movement | undefined {
  const { pointers } = drag;
  const last = pointers.get(event.pointerId);
  if (last === undefined) {
    return undefined;
  }
  // The button was let go outside the board, so its pointerup went elsewhere.
  if (event.buttons === 0) {
    pointers.delete(event.pointerId);
    return undefined;
  }
  const point: Point = [event.clientX, event.clientY];
  if (
    !drag.hasMovedBoard &&
    distanceBetween(last, point) < LEAST_DRAG_DISTANCE
  ) {
    return undefined;
  }
  drag.hasMovedBoard = true;
  // This waits for a drag, because a browser sends the click to the element that has the capture. A
  // capture at pointerdown would keep each click from its highlighted space.
  event.currentTarget.setPointerCapture(event.pointerId);
  const before = [...pointers.values()];
  pointers.set(event.pointerId, point);
  return movementBetween(before, [...pointers.values()]);
}

export function useBoardDrag(
  moveBoard: (movement: Movement) => void,
): BoardDrag {
  const dragRef = useRef<Drag>({ pointers: new Map(), hasMovedBoard: false });

  const endPointer = (event: PointerEvent<SVGSVGElement>): void => {
    dragRef.current.pointers.delete(event.pointerId);
  };

  return {
    isPointerDown: () => dragRef.current.pointers.size > 0,
    handlers: {
      onPointerDown: (event) => {
        if (event.button === 0) {
          dragRef.current = startPointer(dragRef.current, event);
        }
      },
      onPointerMove: (event) => {
        const movement = followPointer(dragRef.current, event);
        if (movement !== undefined) {
          moveBoard(movement);
        }
      },
      onPointerUp: endPointer,
      onPointerCancel: endPointer,
      onClickCapture: (event) => {
        // A browser sends a click after a mouse drag too.
        if (dragRef.current.hasMovedBoard) {
          event.stopPropagation();
        }
      },
    },
  };
}
