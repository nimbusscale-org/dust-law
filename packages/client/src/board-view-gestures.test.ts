// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  surroundingSpaces,
  type Space,
} from "@dust-law/engine/src/board.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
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

function viewNumbers(svg: Element): number[] {
  return (svg.getAttribute("viewBox") ?? "").split(" ").map(Number);
}

function pointerAt(clientX: number, pointerId = 1) {
  return {
    pointerType: "touch",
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

  // FR-98: a pinch that starts on a highlighted space doesn't choose it.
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
  const [, , start] = viewNumbers(svg);
  const finger = { isPrimary: true, pointerType: "touch" };

  fireEvent.pointerDown(svg, { ...pointerAt(799), pointerType: "mouse" });
  fireEvent.pointerDown(svg, { ...pointerAt(400, 2), ...finger });
  fireEvent.pointerMove(svg, { ...pointerAt(300, 2), ...finger });

  // FR-93: the player is panning, so the zoom is the same.
  expect(viewNumbers(svg)[2]).toBe(start);
});

it("keeps panning with the mouse when a finger touches the board", () => {
  const { svg } = showBoard();
  const [startX = NaN, startY, ...startSize] = viewNumbers(svg);
  const mouse = { pointerType: "mouse" };

  fireEvent.pointerDown(svg, { ...pointerAt(400), ...mouse });
  fireEvent.pointerMove(svg, { ...pointerAt(450), ...mouse });
  fireEvent.pointerDown(svg, { ...pointerAt(200, 2), isPrimary: true });
  fireEvent.pointerMove(svg, { ...pointerAt(500), ...mouse });

  // Bug: a finger that touched the board ended a drag by the mouse.
  expect(viewNumbers(svg)).toEqual([startX - 100, startY, ...startSize]);
});

it("stops panning when the left button lifts while the right one is held", () => {
  const { svg } = showBoard();
  const mouse = { pointerType: "mouse" };
  fireEvent.pointerDown(svg, { ...pointerAt(400), ...mouse });
  fireEvent.pointerMove(svg, { ...pointerAt(450), ...mouse });
  const dragged = svg.getAttribute("viewBox");

  fireEvent.pointerMove(svg, { ...pointerAt(550), ...mouse, buttons: 2 });

  // Bug: the board kept panning after the left button lifted, until the right one did too.
  expect(svg.getAttribute("viewBox")).toBe(dragged);
});

it("zooms by as much as the fingers on a trackpad do", () => {
  const { svg } = showBoard();
  const [, , start = NaN] = viewNumbers(svg);

  // Chromium's deltaY for a pinch to twice the distance, in ten events.
  for (let sent = 0; sent < 10; sent += 1) {
    fireEvent.wheel(svg, { deltaY: -10 * Math.log(2), ctrlKey: true });
  }

  // Bug: a trackpad pinch to twice the distance zoomed by only 1.15 times.
  expect(viewNumbers(svg)[2]).toBeCloseTo(start / 2, 3);
});

it("draws the same tile differently in each space", () => {
  const [tile] = shapeCatalog.shapes
    .filter(({ id }) => id === "open")
    .map((shape) => shape.tile);
  if (tile === undefined) {
    throw new Error("The shape catalog has no start tile.");
  }
  const spaces = [SPACE, ...surroundingSpaces(SPACE)];
  const board = spaces.reduce(
    (laid, space) => layTile(laid, space, tile, 0),
    emptyBoard,
  );

  render(
    createElement(BoardView, {
      board,
      highlightedSpaces: [],
      onChooseSpace: vi.fn(),
    }),
  );
  const drawings = [...document.querySelectorAll("[data-space]")].map(
    (element) => element.innerHTML,
  );

  // Bug: a tile had the same rocks and dunes at opposite corners of the start tile.
  expect(new Set(drawings).size).toBe(spaces.length);
});
