import { useEffect, useEffectEvent, useRef, type RefObject } from "react";
import type { Movement } from "./board-view-box.js";
import type { Point } from "./tile-geometry.js";

// Only WebKit sends these events, so TypeScript's DOM types don't have them.
interface WebKitGestureEvent extends UIEvent {
  readonly clientX: number;
  readonly clientY: number;
  // The zoom since the gesture started.
  readonly scale: number;
}

declare global {
  interface HTMLElementEventMap {
    gesturestart: WebKitGestureEvent;
    gesturechange: WebKitGestureEvent;
    gestureend: WebKitGestureEvent;
  }
}

interface Gesture {
  readonly scale: number;
  readonly isByPointers: boolean;
}

const NEW_GESTURE: Gesture = { scale: 1, isByPointers: false };

const PIXELS_PER_LINE = 16;
const PIXELS_PER_PAGE = 800;
const WHEEL_PIXELS_PER_ZOOM = 500;
// Chrome, Edge and Firefox send a trackpad's pinch as wheel events. In Chrome and Edge, a deltaY is
// -100 times the natural log of its zoom. In Firefox on Windows and Linux, it's -100 times the change
// in the pinch's scale since the event before. The two are close only while that scale is near 1.
// This code uses the Chrome and Edge formula for both, so a long pinch in Firefox there zooms by more
// or less than the fingers do. Safari on a Mac sends only the gesture events for a pinch.
const PINCH_PIXELS_PER_ZOOM = 100;
// A mouse wheel turned with Ctrl held sets ctrlKey too, but it usually turns by more than this at a time.
const MOST_PINCH_PIXELS = 50;

function wheelPixels({ deltaY, deltaMode }: WheelEvent): number {
  switch (deltaMode) {
    case WheelEvent.DOM_DELTA_LINE:
      return deltaY * PIXELS_PER_LINE;
    case WheelEvent.DOM_DELTA_PAGE:
      return deltaY * PIXELS_PER_PAGE;
    default:
      return deltaY;
  }
}

function wheelZoom(event: WheelEvent): number {
  const pixels = wheelPixels(event);
  const isPinch =
    event.ctrlKey &&
    event.deltaMode === WheelEvent.DOM_DELTA_PIXEL &&
    Math.abs(pixels) < MOST_PINCH_PIXELS;
  return Math.exp(
    -pixels / (isPinch ? PINCH_PIXELS_PER_ZOOM : WHEEL_PIXELS_PER_ZOOM),
  );
}

function listenForZoom(
  frame: HTMLElement,
  onWheel: (event: WheelEvent) => void,
  onGesture: (event: WebKitGestureEvent) => void,
): () => void {
  // React listens for wheel events passively, so its onWheel can't stop the page from scrolling.
  const options = { passive: false };
  frame.addEventListener("wheel", onWheel, options);
  frame.addEventListener("gesturestart", onGesture, options);
  frame.addEventListener("gesturechange", onGesture, options);
  frame.addEventListener("gestureend", onGesture, options);
  return () => {
    frame.removeEventListener("wheel", onWheel);
    frame.removeEventListener("gesturestart", onGesture);
    frame.removeEventListener("gesturechange", onGesture);
    frame.removeEventListener("gestureend", onGesture);
  };
}

// Zooms with a mouse wheel and with a trackpad's pinch.
export function useBoardZoom(
  frameRef: RefObject<HTMLElement | null>,
  moveBoard: (movement: Movement) => void,
  isPointerDown: () => boolean,
): void {
  const gestureRef = useRef(NEW_GESTURE);

  const zoomAbout = (
    { clientX, clientY }: WheelEvent | WebKitGestureEvent,
    zoom: number,
  ): void => {
    const point: Point = [clientX, clientY];
    moveBoard({ from: point, to: point, zoom });
  };

  const handleWheel = useEffectEvent((event: WheelEvent): void => {
    event.preventDefault();
    zoomAbout(event, wheelZoom(event));
  });

  const handleGesture = useEffectEvent((event: WebKitGestureEvent): void => {
    event.preventDefault();
    const last =
      event.type === "gesturestart" ? NEW_GESTURE : gestureRef.current;
    // Safari on an iPad sends both pointer events and gesture events for a pinch with two fingers.
    // A gesture that had a pointer down doesn't zoom here, even once its pointers lift, so the board
    // zooms only once for the pinch.
    const isByPointers = last.isByPointers || isPointerDown();
    const scale = event.type === "gesturestart" ? 1 : event.scale;
    gestureRef.current = { scale, isByPointers };
    if (event.type === "gesturechange" && !isByPointers) {
      zoomAbout(event, scale / last.scale);
    }
  });

  useEffect(() => {
    const frame = frameRef.current;
    if (frame === null) {
      return undefined;
    }
    return listenForZoom(
      frame,
      (event) => {
        handleWheel(event);
      },
      (event) => {
        handleGesture(event);
      },
    );
  }, [frameRef]);
}
