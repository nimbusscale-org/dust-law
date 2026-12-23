// @vitest-environment jsdom
import { emptyBoard, type Space } from "@dust-law/engine/src/board.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BoardView } from "./board-view.js";

const SPACE: Space = { x: 0, y: 0 };

function findOne(selector: string): Element {
  const element = document.querySelector(selector);
  if (element === null) {
    throw new Error(`Found no ${selector}.`);
  }
  return element;
}

function showBoard() {
  const onChooseSpace = vi.fn<(space: Space) => void>();
  render(
    createElement(BoardView, {
      board: emptyBoard,
      highlightedSpaces: [SPACE],
      onChooseSpace,
    }),
  );
  return {
    onChooseSpace,
    svg: findOne("svg[data-board]"),
    highlight: findOne("[data-highlighted-space]"),
  };
}

function pointerAt(clientX: number, pointerId = 1) {
  return {
    clientX,
    clientY: 300,
    pointerId,
    isPrimary: pointerId === 1,
    button: 0,
    buttons: 1,
  };
}

beforeEach(() => {
  // jsdom has no pointer capture.
  Object.assign(Element.prototype, { setPointerCapture: vi.fn() });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 800, 600),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("chooses a highlighted space when the finger wobbles during a tap", () => {
  const { onChooseSpace, svg, highlight } = showBoard();
  const start = svg.getAttribute("viewBox");

  fireEvent.pointerDown(highlight, pointerAt(400));
  fireEvent.pointerMove(highlight, pointerAt(403));
  fireEvent.pointerUp(highlight, { ...pointerAt(403), buttons: 0 });
  fireEvent.click(highlight);

  // FR-98: a tap that wobbles still chooses the space.
  expect(onChooseSpace.mock.calls).toEqual([[SPACE]]);
  // FR-93: the player hasn't panned or zoomed, so the view is the same.
  expect(svg.getAttribute("viewBox")).toBe(start);
});

it("chooses nothing after a pinch on a highlighted space", () => {
  const { onChooseSpace, highlight } = showBoard();

  fireEvent.pointerDown(highlight, pointerAt(380));
  fireEvent.pointerDown(highlight, pointerAt(420, 2));
  fireEvent.pointerUp(highlight, { ...pointerAt(420, 2), buttons: 0 });
  fireEvent.pointerUp(highlight, { ...pointerAt(380), buttons: 0 });
  fireEvent.click(highlight);

  // FR-93: the player is zooming with two fingers, not tapping the space.
  expect(onChooseSpace).not.toHaveBeenCalled();
});

it("doesn't pan when the mouse comes back after it was let go outside", () => {
  const { svg } = showBoard();
  const start = svg.getAttribute("viewBox");

  fireEvent.pointerDown(svg, pointerAt(799));
  fireEvent.pointerMove(svg, { ...pointerAt(500), buttons: 0 });
  fireEvent.pointerMove(svg, { ...pointerAt(400), buttons: 0 });

  // FR-93: the player isn't panning any more, so the view is the same.
  expect(svg.getAttribute("viewBox")).toBe(start);
});

it("doesn't zoom when a finger comes down after a mouse let go outside", () => {
  const { svg } = showBoard();
  const viewWidth = () => svg.getAttribute("viewBox")?.split(" ")[2];
  const start = viewWidth();

  fireEvent.pointerDown(svg, pointerAt(799));
  fireEvent.pointerDown(svg, { ...pointerAt(400, 2), isPrimary: true });
  fireEvent.pointerMove(svg, { ...pointerAt(300, 2), isPrimary: true });

  // FR-93: the player is panning, so the zoom is the same.
  expect(viewWidth()).toBe(start);
});
