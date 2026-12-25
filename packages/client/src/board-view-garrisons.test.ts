// @vitest-environment jsdom
import { emptyBoard, layTile, type Space } from "@dust-law/engine/src/board.js";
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
  readonly isGarrison?: boolean;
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

const LEFT_SPACE: Space = { x: -1, y: 2 };
const RIGHT_SPACE: Space = { x: 2, y: -1 };
const ROAD_SPACE: Space = { x: 0, y: 0 };

const BOARD = [
  { space: LEFT_SPACE, tile: shapeTile("twin-walls") },
  { space: RIGHT_SPACE, tile: shapeTile("twin-walls") },
  { space: ROAD_SPACE, tile: shapeTile("road-junction") },
].reduce(
  (board, { space, tile }) => layTile(board, space, tile, 90),
  emptyBoard,
);

const LEFT_NAME = "-1,2 bastion-0";
const RIGHT_NAME = "2,-1 bastion-1";
const ROAD_NAME = "0,0 road-2";
const LEFT: EnforcerSegment = { space: LEFT_SPACE, type: "bastion", index: 0 };
const RIGHT: EnforcerSegment = {
  space: RIGHT_SPACE,
  type: "bastion",
  index: 1,
};
const ROAD: EnforcerSegment = { space: ROAD_SPACE, type: "road", index: 2 };

const GARRISON_COLOR = "#1f77b4";
const ENFORCERS: readonly Enforcer[] = [
  { segment: LEFT, color: GARRISON_COLOR },
  { segment: RIGHT, color: "#d62728" },
  { segment: ROAD, color: GARRISON_COLOR },
];
const CHOICES_BY_NAME = { [LEFT_NAME]: LEFT, [RIGHT_NAME]: RIGHT };

function showBoard({
  enforcers = ENFORCERS,
  garrisonChoices = [],
}: {
  readonly enforcers?: readonly Enforcer[];
  readonly garrisonChoices?: readonly EnforcerSegment[];
}) {
  const onChooseGarrison = vi.fn<(segment: EnforcerSegment) => void>();
  const onChooseOther = vi.fn<(chosen: Space | EnforcerSegment) => void>();
  const { unmount } = render(
    createElement(BoardView, {
      board: BOARD,
      highlightedSpaces: [],
      onChooseSpace: onChooseOther,
      enforcers,
      onChooseSegment: onChooseOther,
      garrisonChoices,
      onChooseGarrison,
    }),
  );
  return { onChooseGarrison, onChooseOther, unmount };
}

function findOne(selector: string): Element {
  const [element, ...others] = document.querySelectorAll(selector);
  if (element === undefined || others.length > 0) {
    throw new Error(`Expected exactly one ${selector}.`);
  }
  return element;
}

function enforcerOf(name: string): Element {
  return findOne(`[data-enforcer="${name}"]`);
}

function markerOf(name: string): Element {
  return findOne(`[data-garrison-choice="${name}"]`);
}

function valuesOf(attribute: string): (string | null)[] {
  return [...document.querySelectorAll(`[${attribute}]`)]
    .map((element) => element.getAttribute(attribute))
    .toSorted();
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

// Each enforcer's place and size, and how it's drawn.
function drawnEnforcers() {
  return [LEFT_NAME, RIGHT_NAME, ROAD_NAME].map((name) => {
    const enforcer = enforcerOf(name);
    return {
      transform: enforcer.getAttribute("transform"),
      drawing: enforcer.innerHTML,
    };
  });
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

it("marks only the garrisons, each where its enforcer stood", () => {
  const { unmount } = showBoard({});
  const before = drawnEnforcers();
  unmount();

  showBoard({
    enforcers: ENFORCERS.map((enforcer) => ({
      ...enforcer,
      isGarrison: enforcer.segment === LEFT,
    })),
  });
  const after = drawnEnforcers();

  // FR-128.
  expect(
    [...document.querySelectorAll("[data-garrison]")].map((garrison) =>
      garrison.getAttribute("data-enforcer"),
    ),
  ).toEqual([LEFT_NAME]);
  // FR-128: a player can see which enforcer is a garrison.
  expect(after[0]?.drawing).not.toBe(before[0]?.drawing);
  expect(after.slice(1)).toEqual(before.slice(1));
  // FR-128: a garrison stands where it stood as a judge, at the same size.
  expect(after[0]?.transform).toBe(before[0]?.transform);
  // FR-111-4.
  expect(
    enforcerOf(LEFT_NAME).querySelector(`[fill="${GARRISON_COLOR}"]`),
  ).not.toBeNull();
});

describe("the garrison choices", () => {
  it("are each marked at their judge, which is still drawn", () => {
    const { unmount } = showBoard({});
    const before = drawnEnforcers();
    unmount();

    showBoard({ garrisonChoices: [LEFT, RIGHT] });

    // FR-70.
    expect(valuesOf("data-garrison-choice")).toEqual(
      [LEFT_NAME, RIGHT_NAME].toSorted(),
    );
    for (const name of [LEFT_NAME, RIGHT_NAME]) {
      const marker = markerOf(name);
      // FR-70: the marker shows the player which judge they can leave.
      expect(translationOf(marker)).toEqual(translationOf(enforcerOf(name)));
      // FR-70: no enforcer covers a marker, since an element later in the document is drawn over the
      // ones before it.
      expect(
        [...document.querySelectorAll("[data-enforcer]")].every(
          (enforcer) =>
            enforcer.compareDocumentPosition(marker) ===
            Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      ).toBe(true);
    }
    // FR-128: the judges are still on the board, and none is a garrison yet.
    expect(drawnEnforcers()).toEqual(before);
    expect(valuesOf("data-garrison")).toEqual([]);
  });

  it.each(POINTER_TYPES)("are chosen with a tap or click by %s", (type) => {
    const { onChooseGarrison, onChooseOther } = showBoard({
      garrisonChoices: [LEFT, RIGHT],
    });

    for (const [name, segment] of Object.entries(CHOICES_BY_NAME)) {
      const marker = markerOf(name);
      const pointer = pointerAt(PAGE_MIDDLE, type);
      onChooseGarrison.mockClear();
      fireEvent.pointerDown(marker, pointer);
      fireEvent.pointerUp(marker, { ...pointer, buttons: 0 });
      fireEvent.click(marker, pointer);

      // FR-70: the player leaves the judge whose marker they chose.
      expect(onChooseGarrison.mock.calls).toEqual([[segment]]);
    }
    // FR-70: leaving a garrison neither lays a tile nor deploys an enforcer.
    expect(onChooseOther).not.toHaveBeenCalled();
  });

  it.each(POINTER_TYPES)("aren't chosen by a drag by %s", (type) => {
    const { onChooseGarrison } = showBoard({ garrisonChoices: [LEFT] });
    const marker = markerOf(LEFT_NAME);
    const board = findOne("svg[data-board]");
    const viewBefore = board.getAttribute("viewBox");

    fireEvent.pointerDown(marker, pointerAt(PAGE_MIDDLE, type));
    fireEvent.pointerMove(marker, {
      ...pointerAt(OFF_CENTER, type),
      button: -1,
    });
    fireEvent.pointerUp(marker, { ...pointerAt(OFF_CENTER, type), buttons: 0 });
    // A browser sends a click after a mouse drag, since the marker is still under the pointer.
    fireEvent.click(marker, pointerAt(OFF_CENTER, type));

    // FR-93: a drag that starts on a marker pans the board.
    expect(board.getAttribute("viewBox")).not.toBe(viewBefore);
    // FR-70: a drag is no choice.
    expect(onChooseGarrison).not.toHaveBeenCalled();
  });
});
