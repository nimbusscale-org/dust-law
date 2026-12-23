import { useRef, type MouseEvent, type PointerEvent } from "react";
import type { Movement } from "./board-view-box.js";
import { distanceBetween, type Point } from "./tile-geometry.js";

// In pixels. A finger or a mouse seldom stays quite still during a tap or a click.
const LEAST_DRAG_DISTANCE = 5;

// A browser sends the click after a drag right away.
const MOST_CLICK_DELAY_MILLISECONDS = 300;

const PRIMARY_BUTTON = 1;

interface PointerDown {
  readonly type: string;
  // Where the pointer was last followed to.
  readonly point: Point;
}

interface Drag {
  // Each pointer that's down, by its pointerId.
  readonly pointers: Map<number, PointerDown>;
  hasMovedBoard: boolean;
  // When a pointer last lifted, as an event's timeStamp.
  lastLiftedAt: number;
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

// How far the farthest point is from the middle of the points. It's at least 1, even for a single
// point, so one spread can always be divided by another.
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

function pointsOf({ pointers }: Drag): Point[] {
  return [...pointers.values()].map(({ point }) => point);
}

function startPointer(drag: Drag, event: PointerEvent<SVGSVGElement>): void {
  const { pointers } = drag;
  if (event.isPrimary) {
    // A primary pointer goes down only when no other of its type is, so a pointer of the same type
    // left here is one whose pointerup never reached the board.
    for (const [pointerId, { type }] of pointers) {
      if (type === event.pointerType) {
        pointers.delete(pointerId);
      }
    }
  }
  // A second finger starts a pinch, which is a drag from its first step.
  drag.hasMovedBoard = pointers.size > 0;
  pointers.set(event.pointerId, {
    type: event.pointerType,
    point: [event.clientX, event.clientY],
  });
}

function endPointer(drag: Drag, event: PointerEvent<SVGSVGElement>): void {
  if (drag.pointers.delete(event.pointerId)) {
    drag.lastLiftedAt = event.timeStamp;
  }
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
  // A mouse sends no pointerup here when its button is let go outside the board, or while another
  // button is still held.
  if ((event.buttons & PRIMARY_BUTTON) === 0) {
    endPointer(drag, event);
    return undefined;
  }
  const point: Point = [event.clientX, event.clientY];
  if (
    !drag.hasMovedBoard &&
    distanceBetween(last.point, point) < LEAST_DRAG_DISTANCE
  ) {
    return undefined;
  }
  drag.hasMovedBoard = true;
  // This waits for a drag, because a browser sends the click to the element that has the capture. A
  // capture at pointerdown would keep each click from the element under the pointer.
  event.currentTarget.setPointerCapture(event.pointerId);
  const before = pointsOf(drag);
  pointers.set(event.pointerId, { ...last, point });
  return movementBetween(before, pointsOf(drag));
}

function isClickOfDrag(
  { pointers, hasMovedBoard, lastLiftedAt }: Drag,
  { timeStamp }: MouseEvent<SVGSVGElement>,
): boolean {
  return (
    hasMovedBoard &&
    (pointers.size > 0 ||
      timeStamp - lastLiftedAt < MOST_CLICK_DELAY_MILLISECONDS)
  );
}

export function useBoardDrag(
  moveBoard: (movement: Movement) => void,
): BoardDrag {
  const dragRef = useRef<Drag>({
    pointers: new Map(),
    hasMovedBoard: false,
    lastLiftedAt: 0,
  });

  const handlePointerEnd = (event: PointerEvent<SVGSVGElement>): void => {
    endPointer(dragRef.current, event);
  };

  return {
    isPointerDown: () => dragRef.current.pointers.size > 0,
    handlers: {
      onPointerDown: (event) => {
        if (event.button === 0) {
          startPointer(dragRef.current, event);
        }
      },
      onPointerMove: (event) => {
        const movement = followPointer(dragRef.current, event);
        if (movement !== undefined) {
          moveBoard(movement);
        }
      },
      onPointerUp: handlePointerEnd,
      onPointerCancel: handlePointerEnd,
      onClickCapture: (event) => {
        // A browser sends a click after a mouse drag too.
        if (isClickOfDrag(dragRef.current, event)) {
          event.stopPropagation();
        }
      },
    },
  };
}
