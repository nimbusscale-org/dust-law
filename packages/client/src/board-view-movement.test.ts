// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  spaceKey,
  type Board,
  type Space,
} from "@dust-law/engine/src/board.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardView } from "./board-view.js";

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Box extends Point {
  readonly width: number;
  readonly height: number;
}

type PointerType = "mouse" | "touch";

// Where the board is on the page. It isn't at the page's corner, so a view that mixes up a place on
// the page with a place on the board fails.
const PAGE_BOX: Box = { x: 40, y: 20, width: 800, height: 600 };
const PAGE_MIDDLE: Point = { x: 440, y: 320 };
const OFF_CENTER: Point = { x: 260, y: 470 };
const POINTER_TYPES: PointerType[] = ["mouse", "touch"];

const [startShape] = shapeCatalog.shapes.filter(({ id }) => id === "open");
if (startShape === undefined) {
  throw new Error("The shape catalog has no start tile.");
}
const START_TILE = startShape.tile;
const START_BOARD = layTile(emptyBoard, { x: 0, y: 0 }, START_TILE, 0);

function boardViewOf(board: Board, highlightedSpaces: readonly Space[] = []) {
  return createElement(BoardView, {
    board,
    highlightedSpaces,
    onChooseSpace: vi.fn(),
  });
}

function findOne(selector: string, within: ParentNode = document): Element {
  const [element, ...others] = within.querySelectorAll(selector);
  if (element === undefined || others.length > 0) {
    throw new Error(
      `Expected one ${selector}, and found ${String(element ? others.length + 1 : 0)}.`,
    );
  }
  return element;
}

function boardSvg(): Element {
  return findOne("svg[data-board]");
}

function highlightedElement(space: Space): Element {
  return findOne(`[data-highlighted-space="${spaceKey(space)}"]`);
}

function view(): Box {
  const numbers = (boardSvg().getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [x = NaN, y = NaN, width = NaN, height = NaN] = numbers;
  if (![x, y, width, height].every(Number.isFinite)) {
    throw new Error("The board's viewBox isn't four numbers.");
  }
  return { x, y, width, height };
}

function middleOf({ x, y, width, height }: Box): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

// How many pixels one unit of the board is on the page. An svg fits its whole viewBox in its box.
function pixelsPerUnit({ width, height }: Box): number {
  return Math.min(PAGE_BOX.width / width, PAGE_BOX.height / height);
}

// The point of the board that the page shows at the given point.
function boardPointAt(point: Point): Point {
  const box = view();
  const middle = middleOf(box);
  const scale = pixelsPerUnit(box);
  return {
    x: middle.x + (point.x - PAGE_MIDDLE.x) / scale,
    y: middle.y + (point.y - PAGE_MIDDLE.y) / scale,
  };
}

function pixelsBetween(one: Point, other: Point): number {
  return Math.hypot(one.x - other.x, one.y - other.y) * pixelsPerUnit(view());
}

function pointerAt(
  { x, y }: Point,
  pointerType: PointerType = "mouse",
  pointerId = 1,
) {
  return {
    clientX: x,
    clientY: y,
    pointerType,
    pointerId,
    isPrimary: pointerId === 1,
    button: 0,
    buttons: 1,
  };
}

function drag(
  element: Element,
  { from, to }: { readonly from: Point; readonly to: Point },
  pointerType: PointerType = "mouse",
): void {
  const steps = 10;
  fireEvent.pointerDown(element, pointerAt(from, pointerType));
  for (let step = 1; step <= steps; step += 1) {
    const point = {
      x: from.x + ((to.x - from.x) * step) / steps,
      y: from.y + ((to.y - from.y) * step) / steps,
    };
    fireEvent.pointerMove(element, {
      ...pointerAt(point, pointerType),
      button: -1,
    });
  }
  fireEvent.pointerUp(element, { ...pointerAt(to, pointerType), buttons: 0 });
}

// Moves two fingers evenly away from the middle, or toward it, one pixel at a time. Leaves both down.
function pinch(
  middle: Point,
  { from, to }: { readonly from: number; readonly to: number },
): void {
  const svg = boardSvg();
  const left = (distance: number) =>
    pointerAt({ x: middle.x - distance, y: middle.y }, "touch", 1);
  const right = (distance: number) =>
    pointerAt({ x: middle.x + distance, y: middle.y }, "touch", 2);
  fireEvent.pointerDown(svg, left(from));
  fireEvent.pointerDown(svg, right(from));
  const direction = Math.sign(to - from);
  for (let step = 1; step <= Math.abs(to - from); step += 1) {
    const distance = from + direction * step;
    fireEvent.pointerMove(svg, { ...left(distance), button: -1 });
    fireEvent.pointerMove(svg, { ...right(distance), button: -1 });
  }
}

function press(name: "Zoom in" | "Zoom out"): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

function expectSamePoint(actual: Point, expected: Point): void {
  expect(actual.x).toBeCloseTo(expected.x, 3);
  expect(actual.y).toBeCloseTo(expected.y, 3);
}

function setPageBox({ x, y, width, height }: Box): void {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(x, y, width, height),
  );
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(height);
}

beforeEach(() => {
  // jsdom has no pointer capture.
  Object.assign(Element.prototype, {
    setPointerCapture: vi.fn(),
    releasePointerCapture: vi.fn(),
    hasPointerCapture: () => false,
  });
  setPageBox(PAGE_BOX);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the view of the board", () => {
  it("opens on the start tile", () => {
    render(boardViewOf(layTile(START_BOARD, { x: 3, y: -2 }, START_TILE, 0)));

    // FR-94.
    expectSamePoint(middleOf(view()), { x: 50, y: 50 });
  });

  it("zooms with the buttons about its middle", () => {
    render(boardViewOf(START_BOARD));
    drag(boardSvg(), { from: PAGE_MIDDLE, to: OFF_CENTER });
    const start = view();

    press("Zoom in");
    const zoomedIn = view();

    // FR-93.
    expect(zoomedIn.width).toBeLessThan(start.width);
    expect(zoomedIn.height).toBeLessThan(start.height);
    expectSamePoint(middleOf(zoomedIn), middleOf(start));

    press("Zoom out");
    const zoomedOut = view();

    // FR-93.
    expect(zoomedOut.width).toBeGreaterThan(zoomedIn.width);
    expect(zoomedOut.height).toBeGreaterThan(zoomedIn.height);
    expectSamePoint(middleOf(zoomedOut), middleOf(start));
  });

  it("zooms out from where it opens", () => {
    render(boardViewOf(START_BOARD));
    const start = view();

    press("Zoom out");

    // FR-93.
    expect(view().width).toBeGreaterThan(start.width);
    expect(view().height).toBeGreaterThan(start.height);
  });

  it.each(POINTER_TYPES)("pans with a drag by %s", (type) => {
    render(boardViewOf(START_BOARD));
    for (const zoom of ["Zoom in", "Zoom out", "Zoom out"] as const) {
      press(zoom);
      const start = view();
      const grabbed = boardPointAt(OFF_CENTER);
      const to = { x: OFF_CENTER.x + 150, y: OFF_CENTER.y - 90 };

      drag(boardSvg(), { from: OFF_CENTER, to }, type);

      // FR-93: the point under the pointer stays under it.
      expectSamePoint(boardPointAt(to), grabbed);
      // FR-93: a pan doesn't zoom.
      expect(view().width).toBeCloseTo(start.width, 3);
      expect(view().height).toBeCloseTo(start.height, 3);
    }
  });

  it("pans with a drag that starts on a highlighted space", () => {
    const space = { x: 1, y: 0 };
    render(boardViewOf(START_BOARD, [space]));
    const grabbed = boardPointAt(PAGE_MIDDLE);

    drag(highlightedElement(space), { from: PAGE_MIDDLE, to: OFF_CENTER });

    // FR-93.
    expectSamePoint(boardPointAt(OFF_CENTER), grabbed);
  });

  it("stays still when the mouse moves after a drag", () => {
    render(boardViewOf(START_BOARD));
    drag(boardSvg(), { from: PAGE_MIDDLE, to: OFF_CENTER });
    const dragged = view();

    fireEvent.pointerMove(boardSvg(), {
      ...pointerAt(PAGE_MIDDLE),
      button: -1,
      buttons: 0,
    });

    // FR-93: only a drag pans.
    expect(view()).toEqual(dragged);
  });

  it("zooms with the mouse wheel about the pointer", () => {
    render(boardViewOf(START_BOARD));
    const start = view();
    const pointedAt = boardPointAt(OFF_CENTER);
    const at = { clientX: OFF_CENTER.x, clientY: OFF_CENTER.y };

    const pageScrolls = fireEvent.wheel(boardSvg(), { ...at, deltaY: -100 });
    const zoomedIn = view();

    // FR-93.
    expect(zoomedIn.width).toBeLessThan(start.width);
    expectSamePoint(boardPointAt(OFF_CENTER), pointedAt);
    // FR-93: the wheel zooms the board, and doesn't scroll the page.
    expect(pageScrolls).toBe(false);

    fireEvent.wheel(boardSvg(), { ...at, deltaY: 100 });

    // FR-93.
    expect(view().width).toBeGreaterThan(zoomedIn.width);
    expectSamePoint(boardPointAt(OFF_CENTER), pointedAt);
  });

  it.each([
    { name: "in", from: 60, to: 100 },
    { name: "out", from: 100, to: 60 },
  ])("zooms $name with a pinch about the fingers' middle", ({ from, to }) => {
    render(boardViewOf(START_BOARD));
    const start = view();
    const pinched = boardPointAt(OFF_CENTER);

    pinch(OFF_CENTER, { from, to });

    // FR-93.
    expect(Math.sign(start.width - view().width)).toBe(Math.sign(to - from));
    // FR-93: the point between the fingers stays there, give or take the unevenness of their steps.
    expect(pixelsBetween(boardPointAt(OFF_CENTER), pinched)).toBeLessThan(2);
  });

  it("doesn't jump when one finger lifts from a pinch", () => {
    render(boardViewOf(START_BOARD));
    pinch(PAGE_MIDDLE, { from: 60, to: 100 });
    const left = { x: PAGE_MIDDLE.x - 100, y: PAGE_MIDDLE.y };
    const right = { x: PAGE_MIDDLE.x + 100, y: PAGE_MIDDLE.y };
    const held = boardPointAt(left);

    fireEvent.pointerUp(boardSvg(), {
      ...pointerAt(right, "touch", 2),
      buttons: 0,
    });
    fireEvent.pointerMove(boardSvg(), {
      ...pointerAt({ x: left.x + 1, y: left.y }, "touch", 1),
      button: -1,
    });

    // FR-93: the point under the finger that's left stays under it.
    expect(pixelsBetween(boardPointAt(left), held)).toBeLessThan(2);
  });

  it("stays where the player moved it when a tile is laid", () => {
    const { rerender } = render(boardViewOf(START_BOARD));
    press("Zoom in");
    drag(boardSvg(), { from: PAGE_MIDDLE, to: OFF_CENTER });
    const moved = view();

    rerender(boardViewOf(layTile(START_BOARD, { x: -1, y: 0 }, START_TILE, 0)));

    // FR-93: the view is the player's own, so only the player moves it.
    expect(view()).toEqual(moved);
  });

  it("works before the board has a size on the page", () => {
    setPageBox({ x: 0, y: 0, width: 0, height: 0 });
    render(boardViewOf(START_BOARD));
    const start = view();

    // FR-94.
    expectSamePoint(middleOf(start), { x: 50, y: 50 });

    press("Zoom in");

    // FR-93.
    expect(view().width).toBeLessThan(start.width);

    drag(boardSvg(), { from: PAGE_MIDDLE, to: OFF_CENTER });
    fireEvent.wheel(boardSvg(), { deltaY: -100 });

    // FR-93: view() refuses a viewBox that isn't four numbers.
    expect(view().width).toBeGreaterThan(0);
    expect(view().height).toBeGreaterThan(0);
  });
});
