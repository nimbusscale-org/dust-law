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
// Chromium sends a trackpad pinch as wheel events with ctrlKey set, whose deltaY is -100 times the
// natural logarithm of the zoom. This rate makes the board zoom by as much as the fingers do.
const PINCH_ZOOM_PER_PIXEL = 0.01;
// A mouse wheel turned with the Ctrl key held looks like a pinch, but with a far bigger deltaY.
const MOST_PINCH_ZOOM_PER_EVENT = 0.25;
const PRIMARY_BUTTON = 1;

type MoveView = (viewMove: ViewMove) => void;

interface Gesture {
  // Such as "mouse" or "touch". Every pointer in a gesture is of one kind.
  readonly pointerType: string;
  // Where each pointer that's down was when it last moved the view.
  readonly pointers: Map<number, Point>;
  // Stays true after the last pointer lifts, because the browser sends a drag's click after that.
  isDrag: boolean;
}

function startGesture(pointerType: string): Gesture {
  return { pointerType, pointers: new Map(), isDrag: false };
}

// The gesture that a pointer going down belongs to, or undefined when it belongs to none.
function gestureForPointer(
  current: Gesture,
  { pointerType, isPrimary }: PointerEvent,
): Gesture | undefined {
  const isHeld = current.pointers.size > 0;
  if (pointerType !== current.pointerType) {
    // A drag goes on when a pointer of another kind goes down, such as a palm beside a pen. Before
    // it's a drag, a pointer isn't captured, so it may have lifted outside the svg unheard. Then the
    // other pointer takes over.
    return isHeld && current.isDrag ? undefined : startGesture(pointerType);
  }
  // A primary pointer is the first of its kind to go down, so any pointer of its kind still held here
  // lifted without the svg hearing of it.
  return isPrimary || !isHeld ? startGesture(pointerType) : current;
}

// Gives where the gesture's pointers were and are, or undefined when the pointer drags nothing.
function dragPointer(
  gesture: Gesture,
  pointerId: number,
  point: Point,
): { before: Point[]; after: Point[] } | undefined {
  const { pointers } = gesture;
  const last = pointers.get(pointerId);
  if (last === undefined) {
    return undefined;
  }
  gesture.isDrag ||= distanceBetween(last, point) >= DRAG_THRESHOLD_PIXELS;
  if (!gesture.isDrag) {
    return undefined;
  }
  const before = [...pointers.values()];
  pointers.set(pointerId, point);
  return { before, after: [...pointers.values()] };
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

function wheelZoom({ deltaY, deltaMode, ctrlKey }: WheelEvent): number {
  let pixels = deltaY;
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) {
    pixels *= PIXELS_PER_LINE;
  } else if (deltaMode === WheelEvent.DOM_DELTA_PAGE) {
    pixels *= PIXELS_PER_PAGE;
  }
  if (ctrlKey) {
    const pinch = -pixels * PINCH_ZOOM_PER_PIXEL;
    return Math.exp(
      Math.max(
        -MOST_PINCH_ZOOM_PER_EVENT,
        Math.min(pinch, MOST_PINCH_ZOOM_PER_EVENT),
      ),
    );
  }
  return Math.exp(-pixels * WHEEL_ZOOM_PER_PIXEL);
}

function useGestureHandlers(moveView: MoveView): GestureHandlers {
  const gestureRef = useRef(startGesture("mouse"));

  const liftPointer = ({ pointerId }: PointerEvent) => {
    gestureRef.current.pointers.delete(pointerId);
  };

  return {
    onPointerDown: (event) => {
      if (event.button !== 0) {
        return;
      }
      const gesture = gestureForPointer(gestureRef.current, event);
      if (gesture === undefined) {
        return;
      }
      gestureRef.current = gesture;
      gesture.pointers.set(event.pointerId, [event.clientX, event.clientY]);
      gesture.isDrag ||= gesture.pointers.size > 1;
    },
    onPointerMove: (event) => {
      const { currentTarget, pointerId, clientX, clientY } = event;
      const gesture = gestureRef.current;
      // The browser sends no pointerup when the primary button lifts while another one is held.
      if ((event.buttons & PRIMARY_BUTTON) === 0) {
        liftPointer(event);
        return;
      }
      const moved = dragPointer(gesture, pointerId, [clientX, clientY]);
      if (moved === undefined) {
        return;
      }
      // Capturing a pointer when it goes down would send its click to the svg, and not to the
      // highlighted space under it.
      currentTarget.setPointerCapture(pointerId);
      const elementBox = currentTarget.getBoundingClientRect();
      moveView(moveOfPointers(moved.before, moved.after, elementBox));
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
