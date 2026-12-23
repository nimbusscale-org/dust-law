// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  spaceKey,
  type Board,
  type Space,
} from "@dust-law/engine/src/board.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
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

const PAGE_BOX: Box = { x: 40, y: 20, width: 800, height: 600 };
const PAGE_MIDDLE: Point = { x: 440, y: 320 };
const OFF_CENTER: Point = { x: 260, y: 470 };
const POINTER_TYPES: PointerType[] = ["mouse", "touch"];

const HIGHLIGHTED_SPACES: Space[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: -2 },
];

function shapeTile(id: string): Tile {
  const shape = shapeCatalog.shapes.find((candidate) => candidate.id === id);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape "${id}".`);
  }
  return shape.tile;
}

const START_TILE = shapeTile("open");
const START_BOARD = layTile(emptyBoard, { x: 0, y: 0 }, START_TILE, 0);

// Each shape in a space of its own, some at a negative x or y.
const FULL_BOARD = shapeCatalog.shapes.reduce(
  (board, { tile }, index) =>
    layTile(
      board,
      { x: (index % 6) - 3, y: Math.floor(index / 6) - 2 },
      tile,
      90,
    ),
  emptyBoard,
);

function boardViewOf(
  board: Board,
  highlightedSpaces: readonly Space[],
  onChooseSpace: (space: Space) => void,
) {
  return createElement(BoardView, { board, highlightedSpaces, onChooseSpace });
}

function showBoard(
  board: Board = START_BOARD,
  highlightedSpaces: readonly Space[] = [],
) {
  const onChooseSpace = vi.fn<(space: Space) => void>();
  const { rerender } = render(
    boardViewOf(board, highlightedSpaces, onChooseSpace),
  );
  return {
    onChooseSpace,
    showInstead: (nextBoard: Board) => {
      rerender(boardViewOf(nextBoard, highlightedSpaces, onChooseSpace));
    },
  };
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

function laidTileElement(space: Space): Element {
  return findOne(`[data-space="${spaceKey(space)}"]`);
}

function highlightedElement(space: Space): Element {
  return findOne(`[data-highlighted-space="${spaceKey(space)}"]`);
}

function attributeValues(name: string, within: ParentNode): (string | null)[] {
  return [...within.querySelectorAll(`[${name}]`)].map((element) =>
    element.getAttribute(name),
  );
}

function pointerAt({ x, y }: Point, pointerType: PointerType = "mouse") {
  return {
    clientX: x,
    clientY: y,
    pointerType,
    pointerId: 1,
    isPrimary: true,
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

function tap(element: Element, pointerType: PointerType): void {
  const pointer = pointerAt(PAGE_MIDDLE, pointerType);
  fireEvent.pointerDown(element, pointer);
  fireEvent.pointerUp(element, { ...pointer, buttons: 0 });
  fireEvent.click(element, pointer);
}

function translation(element: Element): Point {
  const transform = element.getAttribute("transform")?.trim() ?? "";
  if (transform === "") {
    return { x: 0, y: 0 };
  }
  const match = /^translate\(\s*([^\s,()]+)(?:[\s,]+([^\s,()]+))?\s*\)$/.exec(
    transform,
  );
  if (match === null) {
    throw new Error(`"${transform}" isn't a single translate.`);
  }
  return { x: Number(match[1]), y: Number(match[2] ?? 0) };
}

function ownPlace(element: Element): Point {
  return {
    x: Number(element.getAttribute("x") ?? 0),
    y: Number(element.getAttribute("y") ?? 0),
  };
}

// Where an svg or rect is on the board. jsdom lays nothing out, so this adds up the attributes that
// place it.
function placeOnBoard(element: Element): Point {
  const board = boardSvg();
  let { x, y } = ownPlace(element);
  let current: Element | null = element;
  while (current !== null && current !== board) {
    const moved = translation(current);
    const nested =
      current !== element && current.tagName === "svg"
        ? ownPlace(current)
        : { x: 0, y: 0 };
    x += moved.x + nested.x;
    y += moved.y + nested.y;
    current = current.parentElement;
  }
  return { x, y };
}

function middleOf({ x, y, width, height }: Box): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

function rectOf(element: Element): Element {
  return element.tagName === "rect" ? element : findOne("rect", element);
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

describe("the tiles on the board", () => {
  it("are each drawn in their own space", () => {
    showBoard(FULL_BOARD);
    const laidTiles = [...FULL_BOARD.laidTiles.values()];

    // FR-128.
    expect(attributeValues("data-space", boardSvg()).toSorted()).toEqual(
      laidTiles.map(({ space }) => spaceKey(space)).toSorted(),
    );
    for (const { space, tile } of laidTiles) {
      const element = laidTileElement(space);
      const [tileSvg] = element.querySelectorAll("svg");
      if (tileSvg === undefined) {
        throw new Error(`No tile is drawn at ${spaceKey(space)}.`);
      }
      // FR-128: a tile is drawn in the 100 by 100 square of its own space.
      expectSamePoint(placeOnBoard(tileSvg), {
        x: 100 * space.x,
        y: 100 * space.y,
      });
      // FR-128: the tile drawn in a space is the one laid there.
      expect(attributeValues("data-segment", element)).toHaveLength(
        tile.bastionSegments.length +
          tile.roadSegments.length +
          (tile.hasOutpost ? 1 : 0),
      );
    }
  });

  it("show their hostiles", () => {
    const hostileTile: Tile = {
      ...START_TILE,
      hostileSegment: { type: "wasteland", index: 0 },
    };
    const space = { x: -1, y: 0 };
    showBoard(layTile(START_BOARD, space, hostileTile, 0));

    // FR-128.
    expect(attributeValues("data-hostile", laidTileElement(space))).toEqual([
      "wasteland",
    ]);
    // FR-128.
    expect(attributeValues("data-hostile", boardSvg())).toHaveLength(1);
  });

  it("look the same on a board with another tile", () => {
    const { showInstead } = showBoard();
    const before = laidTileElement({ x: 0, y: 0 }).innerHTML;

    const west = layTile(emptyBoard, { x: -1, y: 0 }, START_TILE, 0);
    showInstead(layTile(west, { x: 0, y: 0 }, START_TILE, 0));

    // FR-128: a tile's drawing comes from the tile and its space, not from the rest of the board.
    expect(laidTileElement({ x: 0, y: 0 }).innerHTML).toBe(before);
  });
});

describe("the highlighted spaces", () => {
  it("are the ones the board view is given, each in its own square", () => {
    showBoard(START_BOARD, HIGHLIGHTED_SPACES);

    // FR-97.
    expect(
      attributeValues("data-highlighted-space", boardSvg()).toSorted(),
    ).toEqual(HIGHLIGHTED_SPACES.map(spaceKey).toSorted());
    for (const space of HIGHLIGHTED_SPACES) {
      const rect = rectOf(highlightedElement(space));
      const width = Number(rect.getAttribute("width"));
      const height = Number(rect.getAttribute("height"));
      // FR-97: a highlight is in the middle of its space's square.
      expectSamePoint(middleOf({ ...placeOnBoard(rect), width, height }), {
        x: 100 * space.x + 50,
        y: 100 * space.y + 50,
      });
      for (const size of [width, height]) {
        // FR-97: a highlight fills its space, and doesn't cover the next one.
        expect(size).toBeGreaterThanOrEqual(90);
        expect(size).toBeLessThanOrEqual(100);
      }
    }
  });

  it("are chosen with a click", () => {
    const { onChooseSpace } = showBoard(START_BOARD, HIGHLIGHTED_SPACES);

    for (const space of HIGHLIGHTED_SPACES) {
      onChooseSpace.mockClear();
      fireEvent.click(highlightedElement(space));

      // FR-98.
      expect(onChooseSpace.mock.calls).toEqual([[space]]);
    }
  });

  it.each(POINTER_TYPES)("are chosen with a tap or click by %s", (type) => {
    const { onChooseSpace } = showBoard(START_BOARD, HIGHLIGHTED_SPACES);

    tap(highlightedElement({ x: -1, y: 0 }), type);

    // FR-98.
    expect(onChooseSpace.mock.calls).toEqual([[{ x: -1, y: 0 }]]);
  });

  it("are the only spaces a click chooses", () => {
    const { onChooseSpace } = showBoard(START_BOARD, HIGHLIGHTED_SPACES);

    tap(laidTileElement({ x: 0, y: 0 }), "mouse");
    tap(boardSvg(), "mouse");

    // FR-98.
    expect(onChooseSpace).not.toHaveBeenCalled();
  });

  it.each(POINTER_TYPES)("aren't chosen by a drag by %s", (type) => {
    const { onChooseSpace } = showBoard(START_BOARD, HIGHLIGHTED_SPACES);
    const space = highlightedElement({ x: 1, y: 0 });
    const to = { x: PAGE_MIDDLE.x - 120, y: PAGE_MIDDLE.y + 60 };

    drag(space, { from: PAGE_MIDDLE, to }, type);
    // A browser sends a click after a mouse drag, since the space is still under the pointer.
    fireEvent.click(space, pointerAt(to, type));

    // FR-98.
    expect(onChooseSpace).not.toHaveBeenCalled();
  });

  it("can be chosen after a drag that sent no click", () => {
    const { onChooseSpace } = showBoard(START_BOARD, HIGHLIGHTED_SPACES);
    const space = highlightedElement({ x: 1, y: 0 });

    drag(space, { from: PAGE_MIDDLE, to: OFF_CENTER }, "touch");
    tap(space, "touch");

    // FR-98.
    expect(onChooseSpace.mock.calls).toEqual([[{ x: 1, y: 0 }]]);
  });
});
