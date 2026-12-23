import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import {
  fromElementMiddle,
  moveOfPointers,
  moveViewBox,
  OPENING_VIEW_BOX,
  type BoardViewBox,
  type ViewMove,
} from "./board-view-box.js";
import { distanceBetween, type Point } from "./tile-geometry.js";

// A finger wobbles a little during a tap, so a pointer that moves less than this still clicks.
const DRAG_THRESHOLD_PIXELS = 8;

const WHEEL_ZOOM_PER_PIXEL = 0.002;
// A browser can give a wheel's turn in lines or pages in place of pixels.
const PIXELS_PER_LINE = 25;
const PIXELS_PER_PAGE = 500;

type MoveView = (viewMove: ViewMove) => void;

interface Gesture {
  // Where each pointer that's down was when it last moved the view.
  readonly pointers: Map<number, Point>;
  // Stays true after the last pointer lifts, because the browser sends a drag's click after that.
  isDrag: boolean;
}

interface GestureHandlers {
  readonly onPointerDown: (event: PointerEvent<SVGSVGElement>) => void;
  readonly onPointerMove: (event: PointerEvent<SVGSVGElement>) => void;
  readonly onPointerUp: (event: PointerEvent<SVGSVGElement>) => void;
  readonly onPointerCancel: (event: PointerEvent<SVGSVGElement>) => void;
  readonly onClickCapture: (event: MouseEvent<SVGSVGElement>) => void;
}

interface BoardMovement {
  readonly viewBox: BoardViewBox;
  readonly zoomAboutMiddle: (zoom: number) => void;
  readonly gestureHandlers: GestureHandlers;
}

function wheelZoom({ deltaY, deltaMode }: WheelEvent): number {
  let pixels = deltaY;
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) {
    pixels *= PIXELS_PER_LINE;
  } else if (deltaMode === WheelEvent.DOM_DELTA_PAGE) {
    pixels *= PIXELS_PER_PAGE;
  }
  return Math.exp(-pixels * WHEEL_ZOOM_PER_PIXEL);
}

function useGestureHandlers(moveView: MoveView): GestureHandlers {
  const gestureRef = useRef<Gesture>({ pointers: new Map(), isDrag: false });

  const liftPointer = ({ pointerId }: PointerEvent) => {
    gestureRef.current.pointers.delete(pointerId);
  };

  return {
    onPointerDown: ({ button, isPrimary, pointerId, clientX, clientY }) => {
      if (button !== 0) {
        return;
      }
      // A primary pointer is the first of its kind to go down, so any other pointer still held here lifted without
      // the svg hearing of it, such as a mouse button let go outside the svg.
      if (isPrimary || gestureRef.current.pointers.size === 0) {
        gestureRef.current = { pointers: new Map(), isDrag: false };
      }
      const gesture = gestureRef.current;
      gesture.pointers.set(pointerId, [clientX, clientY]);
      gesture.isDrag ||= gesture.pointers.size > 1;
    },
    onPointerMove: (event) => {
      const { currentTarget, pointerId, clientX, clientY } = event;
      const gesture = gestureRef.current;
      const last = gesture.pointers.get(pointerId);
      if (last === undefined) {
        return;
      }
      if (event.buttons === 0) {
        liftPointer(event);
        return;
      }
      const point: Point = [clientX, clientY];
      gesture.isDrag ||= distanceBetween(last, point) >= DRAG_THRESHOLD_PIXELS;
      if (!gesture.isDrag) {
        return;
      }
      // Capturing a pointer when it goes down would send its click to the svg, and not to the
      // highlighted space under it.
      currentTarget.setPointerCapture(pointerId);
      const before = [...gesture.pointers.values()];
      gesture.pointers.set(pointerId, point);
      const after = [...gesture.pointers.values()];
      moveView(
        moveOfPointers(before, after, currentTarget.getBoundingClientRect()),
      );
    },
    onPointerUp: liftPointer,
    onPointerCancel: liftPointer,
    onClickCapture: (event) => {
      if (gestureRef.current.isDrag) {
        event.stopPropagation();
      }
    },
  };
}

// `boardRef` holds the element that the board's svg fills. Meets FR-93.
export function useBoardMovement(
  boardRef: RefObject<HTMLElement | null>,
): BoardMovement {
  const [viewBox, setViewBox] = useState(OPENING_VIEW_BOX);

  useEffect(() => {
    const element = boardRef.current;
    if (element === null) {
      return;
    }
    const zoomWithWheel = (event: WheelEvent) => {
      event.preventDefault();
      const at = fromElementMiddle(
        [event.clientX, event.clientY],
        element.getBoundingClientRect(),
      );
      const zoom = wheelZoom(event);
      setViewBox((current) => moveViewBox(current, { from: at, to: at, zoom }));
    };
    // React's onWheel listens passively, so it can't stop the page from scrolling.
    element.addEventListener("wheel", zoomWithWheel, { passive: false });
    return () => {
      element.removeEventListener("wheel", zoomWithWheel);
    };
  }, [boardRef]);

  const moveView = (viewMove: ViewMove) => {
    setViewBox((current) => moveViewBox(current, viewMove));
  };
  return {
    viewBox,
    zoomAboutMiddle: (zoom) => {
      moveView({ from: [0, 0], to: [0, 0], zoom });
    },
    gestureHandlers: useGestureHandlers(moveView),
  };
}
