// @vitest-environment jsdom
import {
  emptyBoard,
  spaceKey,
  type Space,
} from "@dust-law/engine/src/board.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardView } from "./board-view.js";

type PagePoint = readonly [x: number, y: number];

const PAGE_BOX = new DOMRect(40, 20, 800, 600);
const PAGE_MIDDLE: PagePoint = [440, 320];
const OFF_CENTER: PagePoint = [260, 470];
const SPACE: Space = { x: 1, y: 0 };

const setPointerCapture = vi.fn();

function showBoard() {
  const onChooseSpace = vi.fn<(space: Space) => void>();
  render(
    createElement(BoardView, {
      board: emptyBoard,
      highlightedSpaces: [SPACE],
      onChooseSpace,
    }),
  );
  return onChooseSpace;
}

function findElement(selector: string): Element {
  const element = document.querySelector(selector);
  if (element === null) {
    throw new Error(`Nothing matches ${selector}.`);
  }
  return element;
}

function boardSvg(): Element {
  return findElement("svg[data-board]");
}

function view() {
  const [x = NaN, y = NaN, width = NaN, height = NaN] = (
    boardSvg().getAttribute("viewBox") ?? ""
  )
    .split(" ")
    .map(Number);
  return { x, y, width, height };
}

function boardPointAt([pageX, pageY]: PagePoint): PagePoint {
  const { x, y, width, height } = view();
  const unitsPerPixel = Math.max(
    width / PAGE_BOX.width,
    height / PAGE_BOX.height,
  );
  return [
    x + width / 2 + (pageX - PAGE_MIDDLE[0]) * unitsPerPixel,
    y + height / 2 + (pageY - PAGE_MIDDLE[1]) * unitsPerPixel,
  ];
}

function expectSamePoint(actual: PagePoint, expected: PagePoint): void {
  expect(actual[0]).toBeCloseTo(expected[0], 3);
  expect(actual[1]).toBeCloseTo(expected[1], 3);
}

// Returns false when the board stops what the browser would do itself.
function sendGesture(
  type: "gesturestart" | "gesturechange" | "gestureend",
  scale: number,
): boolean {
  const [clientX, clientY] = OFF_CENTER;
  const event = new Event(type, { bubbles: true, cancelable: true });
  return fireEvent(
    boardSvg(),
    Object.assign(event, { scale, clientX, clientY }),
  );
}

function finger(pointerId: number, [clientX, clientY]: PagePoint) {
  return {
    pointerId,
    clientX,
    clientY,
    pointerType: "touch",
    isPrimary: pointerId === 1,
    button: 0,
    buttons: 1,
  };
}

beforeEach(() => {
  // jsdom has no pointer capture.
  Object.assign(Element.prototype, { setPointerCapture });
  setPointerCapture.mockClear();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    PAGE_BOX,
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("a pinch on a trackpad", () => {
  it("zooms by as much as the fingers do when it comes as wheel events", () => {
    showBoard();
    const start = view();
    const pointedAt = boardPointAt(OFF_CENTER);
    const [clientX, clientY] = OFF_CENTER;

    const steps = 10;
    const browserZooms = Array.from({ length: steps }, () =>
      fireEvent.wheel(boardSvg(), {
        clientX,
        clientY,
        ctrlKey: true,
        deltaY: (-100 * Math.log(1.5)) / steps,
      }),
    );

    // FR-93: the board zooms by the pinch's 1.5, about the pointer.
    expect(start.width / view().width).toBeCloseTo(1.5, 5);
    expectSamePoint(boardPointAt(OFF_CENTER), pointedAt);
    // FR-93: the pinch zooms the board, and not the page.
    expect(browserZooms).not.toContain(true);
  });

  it("zooms by as much as the fingers do when it comes as gesture events", () => {
    showBoard();
    const start = view();
    const pointedAt = boardPointAt(OFF_CENTER);

    for (const scale of [1.5, 0.8]) {
      const before = view();
      const browserZooms = [
        sendGesture("gesturestart", 1),
        sendGesture("gesturechange", 1 + (scale - 1) / 2),
        sendGesture("gesturechange", scale),
        sendGesture("gestureend", scale),
      ];

      // FR-93: the board zooms by the pinch's scale, about the pointer.
      expect(before.width / view().width).toBeCloseTo(scale, 5);
      expectSamePoint(boardPointAt(OFF_CENTER), pointedAt);
      // FR-93: the pinch zooms the board, and not the page.
      expect(browserZooms).not.toContain(true);
    }

    // FR-93: each pinch starts from where the one before left the board.
    expect(start.width / view().width).toBeCloseTo(1.5 * 0.8, 5);
  });
});

describe("a pinch with two fingers", () => {
  it("zooms once when it comes as pointer and gesture events", () => {
    showBoard();
    const start = view();
    const [x, y] = PAGE_MIDDLE;

    fireEvent.pointerDown(boardSvg(), finger(1, [x - 50, y]));
    fireEvent.pointerDown(boardSvg(), finger(2, [x + 50, y]));
    sendGesture("gesturestart", 1);
    fireEvent.pointerMove(boardSvg(), finger(1, [x - 75, y]));
    fireEvent.pointerMove(boardSvg(), finger(2, [x + 75, y]));
    const browserZooms = sendGesture("gesturechange", 1.5);
    fireEvent.pointerUp(boardSvg(), finger(1, [x - 75, y]));
    fireEvent.pointerUp(boardSvg(), finger(2, [x + 75, y]));
    sendGesture("gesturechange", 1.6);
    sendGesture("gestureend", 1.6);

    // FR-93: the board zooms by the fingers' 1.5 only once.
    expect(start.width / view().width).toBeCloseTo(1.5, 5);
    // FR-93: the pinch zooms the board, and not the page.
    expect(browserZooms).toBe(false);
  });
});

describe("a press on a highlighted space", () => {
  it("chooses it when the finger shakes a little", () => {
    const onChooseSpace = showBoard();
    const start = view();
    const space = findElement(`[data-highlighted-space="${spaceKey(SPACE)}"]`);
    const [x, y] = PAGE_MIDDLE;

    fireEvent.pointerDown(space, finger(1, [x, y]));
    fireEvent.pointerMove(space, finger(1, [x + 2, y - 2]));
    // FR-98: a browser sends the click to the element that has the capture, so a press that isn't a
    // drag captures nothing.
    expect(setPointerCapture).not.toHaveBeenCalled();
    fireEvent.pointerUp(space, { ...finger(1, [x + 2, y - 2]), buttons: 0 });
    fireEvent.click(space);

    // FR-98.
    expect(onChooseSpace.mock.calls).toEqual([[SPACE]]);
    // FR-93: a press that isn't a drag doesn't pan.
    expect(view()).toEqual(start);
  });
});

describe("a drag after a press that ended outside the board", () => {
  it("pans and doesn't zoom", () => {
    showBoard();
    const start = view();
    const grabbed = boardPointAt(OFF_CENTER);

    fireEvent.pointerDown(boardSvg(), finger(1, PAGE_MIDDLE));
    fireEvent.pointerDown(boardSvg(), {
      ...finger(3, OFF_CENTER),
      isPrimary: true,
    });
    fireEvent.pointerMove(boardSvg(), finger(3, PAGE_MIDDLE));

    // FR-93.
    expectSamePoint(boardPointAt(PAGE_MIDDLE), grabbed);
    expect(view().width).toBeCloseTo(start.width, 5);
  });
});
