// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  spaceKey,
  type Space,
} from "@dust-law/engine/src/board.js";
import type { EnforcerSegment } from "@dust-law/engine/src/game-state.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardView } from "./board-view.js";

interface Enforcer {
  readonly segment: EnforcerSegment;
  readonly color: string;
}

type PagePoint = readonly [x: number, y: number];

const PAGE_MIDDLE: PagePoint = [440, 320];
const OFF_CENTER: PagePoint = [260, 470];
const POINTER_TYPES = ["mouse", "touch"];

function shapeTile(id: string): Tile {
  const shape = shapeCatalog.shapes.find((candidate) => candidate.id === id);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape "${id}".`);
  }
  return shape.tile;
}

const HOSTILE_TILE: Tile = {
  ...shapeTile("open"),
  hostileSegment: { type: "wasteland", index: 0 },
};

const LAID_TILES: { space: Space; tile: Tile }[] = [
  { space: { x: -1, y: 2 }, tile: shapeTile("road-junction") },
  { space: { x: 0, y: 1 }, tile: shapeTile("outpost") },
  { space: { x: 2, y: -1 }, tile: shapeTile("twin-walls") },
  { space: { x: -2, y: -1 }, tile: HOSTILE_TILE },
];

const BOARD = LAID_TILES.reduce(
  (board, { space, tile }) => layTile(board, space, tile, 90),
  emptyBoard,
);

const ROAD: EnforcerSegment = {
  space: { x: -1, y: 2 },
  type: "road",
  index: 2,
};

const SEGMENTS_BY_NAME: Readonly<Record<string, EnforcerSegment>> = {
  "-1,2 road-2": ROAD,
  "0,1 outpost": { space: { x: 0, y: 1 }, type: "outpost", index: 0 },
  "2,-1 bastion-1": { space: { x: 2, y: -1 }, type: "bastion", index: 1 },
  "-2,-1 wasteland-0": {
    space: { x: -2, y: -1 },
    type: "wasteland",
    index: 0,
  },
};
const SEGMENTS = Object.values(SEGMENTS_BY_NAME);
const SEGMENT_NAMES = Object.keys(SEGMENTS_BY_NAME);

const COLORS = ["#d62728", "#1f77b4", "#2ca02c", "#d62728"];
const ENFORCERS: Enforcer[] = SEGMENTS.map((segment, index) => ({
  segment,
  color: COLORS[index] ?? "#9467bd",
}));

function showBoard({
  enforcers = [],
  deployableSegments = [],
}: {
  readonly enforcers?: readonly Enforcer[];
  readonly deployableSegments?: readonly EnforcerSegment[];
}) {
  const onChooseSpace = vi.fn<(space: Space) => void>();
  const onChooseSegment = vi.fn<(segment: EnforcerSegment) => void>();
  const { unmount } = render(
    createElement(BoardView, {
      board: BOARD,
      highlightedSpaces: [],
      onChooseSpace,
      enforcers,
      deployableSegments,
      onChooseSegment,
    }),
  );
  return { onChooseSpace, onChooseSegment, unmount };
}

function findOne(selector: string): Element {
  const elements = [...document.querySelectorAll(selector)];
  const [element] = elements;
  if (element === undefined || elements.length > 1) {
    throw new Error(
      `Expected one ${selector}, and found ${String(elements.length)}.`,
    );
  }
  return element;
}

function boardSvg(): Element {
  return findOne("svg[data-board]");
}

function markerOf(name: string): Element {
  return findOne(`[data-deployable-segment="${name}"]`);
}

function attributeValues(name: string): (string | null)[] {
  return [...boardSvg().querySelectorAll(`[${name}]`)].map((element) =>
    element.getAttribute(name),
  );
}

function translationOf(element: Element): number[] {
  const transform = element.getAttribute("transform") ?? "";
  const match = /^translate\(\s*([^\s,()]+)[\s,]+([^\s,()]+)\s*\)/.exec(
    transform,
  );
  if (match === null) {
    throw new Error(`"${transform}" doesn't start with a translate.`);
  }
  return [Number(match[1]), Number(match[2])];
}

function tileMarkup(): string[] {
  return LAID_TILES.map(
    ({ space }) => findOne(`[data-space="${spaceKey(space)}"]`).innerHTML,
  );
}

// An element later in the document is drawn over the ones before it.
function isAboveTiles(element: Element): boolean {
  return [...document.querySelectorAll("[data-space]")].every(
    (tile) =>
      tile.compareDocumentPosition(element) ===
      Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

function pointerAt([clientX, clientY]: PagePoint, pointerType: string) {
  return {
    clientX,
    clientY,
    pointerType,
    pointerId: 1,
    isPrimary: true,
    button: 0,
    buttons: 1,
  };
}

beforeEach(() => {
  // jsdom has no pointer capture.
  Object.assign(Element.prototype, { setPointerCapture: vi.fn() });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(40, 20, 800, 600),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the enforcers on the board", () => {
  it("are the ones the board view is given, each in its player color", () => {
    showBoard({ enforcers: ENFORCERS });

    // FR-128.
    expect(attributeValues("data-enforcer").toSorted()).toEqual(
      SEGMENT_NAMES.toSorted(),
    );
    for (const [index, name] of SEGMENT_NAMES.entries()) {
      const enforcer = findOne(`[data-enforcer="${name}"]`);
      const fills = [enforcer, ...enforcer.querySelectorAll("[fill]")].map(
        (part) => part.getAttribute("fill"),
      );
      // FR-111-4.
      expect(fills).toContain(COLORS[index]);
      // FR-128: no tile covers an enforcer.
      expect(isAboveTiles(enforcer)).toBe(true);
    }
  });

  it("leave the tiles and their hostiles as they were", () => {
    const { unmount } = showBoard({});
    const before = tileMarkup();
    unmount();

    showBoard({ enforcers: ENFORCERS });

    // FR-128: the board shows the enforcers and the tiles' hostiles together.
    expect(attributeValues("data-enforcer")).toHaveLength(ENFORCERS.length);
    expect(attributeValues("data-hostile")).toEqual(["wasteland"]);
    expect(tileMarkup()).toEqual(before);
  });

  it("are drawn in code with no animation, as the markers are", () => {
    for (const drawn of [
      { enforcers: ENFORCERS },
      { deployableSegments: SEGMENTS },
    ]) {
      const { unmount } = showBoard(drawn);
      const elements = document.querySelectorAll(
        "[data-enforcer], [data-deployable-segment]",
      );
      const markup = [...elements].map(({ outerHTML }) => outerHTML).join("\n");
      unmount();

      expect(elements).toHaveLength(SEGMENTS.length);
      // FR-123-3, TD-123-1.
      expect(markup).not.toMatch(
        /<(image|feImage|img|picture|video|canvas|foreignObject|iframe|object|embed)\b/i,
      );
      // FR-123-3.
      expect(markup).not.toMatch(
        /<(animate|animateMotion|animateTransform|set)\b|\b(animation|transition)(-[a-z]+)?\s*[:=]/i,
      );
    }
  });
});

describe("the segments to deploy on", () => {
  it("are each marked where their enforcer would stand", () => {
    const { unmount } = showBoard({ enforcers: ENFORCERS });
    const enforcerSpots = SEGMENT_NAMES.map((name) =>
      translationOf(findOne(`[data-enforcer="${name}"]`)),
    );
    unmount();

    showBoard({ deployableSegments: SEGMENTS });

    // FR-99.
    expect(attributeValues("data-deployable-segment").toSorted()).toEqual(
      SEGMENT_NAMES.toSorted(),
    );
    // FR-99: a marker shows the player where the enforcer goes.
    expect(SEGMENT_NAMES.map((name) => translationOf(markerOf(name)))).toEqual(
      enforcerSpots,
    );
    // FR-99: no tile covers a marker.
    expect(
      SEGMENT_NAMES.filter((name) => !isAboveTiles(markerOf(name))),
    ).toEqual([]);
  });

  it.each(POINTER_TYPES)("are chosen with a tap or click by %s", (type) => {
    const { onChooseSegment, onChooseSpace } = showBoard({
      deployableSegments: SEGMENTS,
    });

    for (const [name, segment] of Object.entries(SEGMENTS_BY_NAME)) {
      const marker = markerOf(name);
      const pointer = pointerAt(PAGE_MIDDLE, type);
      onChooseSegment.mockClear();
      fireEvent.pointerDown(marker, pointer);
      fireEvent.pointerUp(marker, { ...pointer, buttons: 0 });
      fireEvent.click(marker, pointer);

      // FR-99: the player deploys on the segment whose marker they chose.
      expect(onChooseSegment.mock.calls).toEqual([[segment]]);
    }
    // FR-98: a marker isn't a highlighted space.
    expect(onChooseSpace).not.toHaveBeenCalled();
  });

  it.each(POINTER_TYPES)("aren't chosen by a drag by %s", (type) => {
    const { onChooseSegment } = showBoard({ deployableSegments: [ROAD] });
    const marker = markerOf("-1,2 road-2");
    const viewBefore = boardSvg().getAttribute("viewBox");

    fireEvent.pointerDown(marker, pointerAt(PAGE_MIDDLE, type));
    fireEvent.pointerMove(marker, {
      ...pointerAt(OFF_CENTER, type),
      button: -1,
    });
    fireEvent.pointerUp(marker, { ...pointerAt(OFF_CENTER, type), buttons: 0 });
    // A browser sends a click after a mouse drag, since the marker is still under the pointer.
    fireEvent.click(marker, pointerAt(OFF_CENTER, type));

    // FR-93: a drag that starts on a marker pans the board.
    expect(boardSvg().getAttribute("viewBox")).not.toBe(viewBefore);
    // FR-99: a drag is no choice.
    expect(onChooseSegment).not.toHaveBeenCalled();
  });
});
