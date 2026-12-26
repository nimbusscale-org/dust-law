// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  type Board,
  type Space,
} from "@dust-law/engine/src/board.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { makePlayerView } from "@dust-law/server/src/player-view.js";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import { findOne, valuesOf } from "./page-queries.test-helper.js";
import { PlayerPage } from "./player-page.js";
import type { PlayerLinkHandlers } from "./server-connection.js";
import { TileDrawing } from "./tile-drawing.js";

const PLAYER_IDS = ["Red", "Blue", "Green"];
const DEAD_ZONE = '[data-dead-zone="2,-1"]';

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

const OUTPOST = shapeTile("outpost");
const LAID_TILES: readonly { readonly space: Space; readonly tile: Tile }[] = [
  { space: { x: 2, y: -2 }, tile: shapeTile("road-straight") },
  { space: { x: 3, y: -1 }, tile: shapeTile("open") },
  { space: { x: 2, y: 0 }, tile: shapeTile("open") },
  { space: { x: 1, y: -1 }, tile: shapeTile("open") },
];

// Only the outpost shape fits at 2,-1, until an outpost is laid at its corner, at 3,0.
const BEFORE_BOARD = LAID_TILES.reduce(
  (board, { space, tile }) => layTile(board, space, tile, 0),
  emptyBoard,
);
const DEAD_ZONE_BOARD = layTile(BEFORE_BOARD, { x: 3, y: 0 }, OUTPOST, 0);

// Red's turn.
function gameWith(board: Board): GameState {
  return {
    board,
    players: PLAYER_IDS.map((id) => ({
      id,
      hand: [OUTPOST],
      enforcerSupply: 7,
      pointsTotal: 0,
    })),
    deployedEnforcers: [],
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
    tileSupply: 6,
    currentPlayerId: "Red",
    discards: [],
    step: { name: "lay" },
  };
}

function openDemo(board: Board): void {
  render(
    createElement(DemoPage, { seed: 1, openingGameState: gameWith(board) }),
  );
}

function openPlayerPage(gameState: GameState, playerId: string): void {
  const opened: PlayerLinkHandlers[] = [];
  render(
    createElement(PlayerPage, {
      linkCode: "a link",
      openPlayerLink: (linkCode: string, handlers: PlayerLinkHandlers) => {
        opened.push(handlers);
        return { act: () => undefined, close: () => undefined };
      },
    }),
  );
  const playerView = makePlayerView(gameState, playerId, [
    { displayName: "Red", playerColor: "red" },
    { displayName: "Blue", playerColor: "blue" },
    { displayName: "Green", playerColor: "green" },
  ]);
  act(() => {
    opened.at(-1)?.onPlayerView(playerView, false);
  });
}

// An element's id, and what points at it, can differ between two drawings that look the same.
function lookOf(element: Element): string {
  return element.outerHTML.replaceAll(
    / id="[^"]*"|url\([^)]*\)|href="#[^"]*"/g,
    "",
  );
}

function hexColorsIn(markup: string): string[] {
  return [...markup.matchAll(/#[0-9a-f]{6}\b/gi)].map(([color]) =>
    color.toLowerCase(),
  );
}

function isGreen(hexColor: string): boolean {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) =>
    Number.parseInt(hexColor.slice(start, start + 2), 16),
  );
  return green > red && green > blue;
}

afterEach(cleanup);

it("the demo shows a dead zone as soon as a laid tile makes one", () => {
  openDemo(BEFORE_BOARD);
  // FR-123-1.
  expect(valuesOf("data-dead-zone")).toEqual([]);

  fireEvent.click(findOne('[data-highlighted-space="3,0"]'));
  // FR-123-1.
  expect(valuesOf("data-dead-zone")).toEqual(["2,-1"]);
});

it.each(PLAYER_IDS)("%s's page shows the dead zones", (playerId) => {
  openPlayerPage(gameWith(DEAD_ZONE_BOARD), playerId);

  // FR-123-1.
  expect(valuesOf("data-dead-zone")).toEqual(["2,-1"]);
  // FR-123-1: a dead zone is still an empty space, not a laid tile.
  expect(valuesOf("data-space")).toHaveLength(DEAD_ZONE_BOARD.laidTiles.size);
});

it("the final board on the end screen shows the dead zones", () => {
  openPlayerPage(
    {
      ...gameWith(DEAD_ZONE_BOARD),
      tileSupply: 0,
      step: { name: "ended", winnerIds: PLAYER_IDS },
    },
    "Green",
  );

  // FR-119, FR-123-1.
  expect(valuesOf("data-end-screen")).toHaveLength(1);
  expect(valuesOf("data-dead-zone")).toEqual(["2,-1"]);
});

it("a dead zone is drawn on the board, in its own space", () => {
  openDemo(DEAD_ZONE_BOARD);
  const deadZone = findOne(DEAD_ZONE);

  // FR-123-1.
  expect(deadZone.closest("svg[data-board]")).not.toBeNull();
  expect(deadZone.getAttribute("transform")).toBe("translate(200 -100)");
});

it("a dead zone has a green that no tile and no highlighted space has", () => {
  openDemo(DEAD_ZONE_BOARD);
  const highlights = [
    ...document.querySelectorAll("[data-highlighted-space]"),
  ].map(({ outerHTML }) => outerHTML);
  const tiles = shapeCatalog.shapes.map(({ tile }) =>
    renderToStaticMarkup(createElement(TileDrawing, { tile, seed: 7 })),
  );
  const otherColors = new Set(hexColorsIn([...highlights, ...tiles].join()));

  expect(highlights).not.toHaveLength(0);
  // FR-123-2.
  expect(
    hexColorsIn(findOne(DEAD_ZONE).outerHTML).filter(
      (color) => isGreen(color) && !otherColors.has(color),
    ),
  ).not.toHaveLength(0);
});

it("a dead zone looks the same each time it's drawn", () => {
  openDemo(DEAD_ZONE_BOARD);
  const look = lookOf(findOne(DEAD_ZONE));
  cleanup();
  openPlayerPage(gameWith(DEAD_ZONE_BOARD), "Blue");

  // FR-123-3: a drawing that changed each time it was drawn would move on the screen.
  expect(lookOf(findOne(DEAD_ZONE))).toBe(look);
});

it("a dead zone is drawn in code, with no image and no animation", () => {
  openDemo(DEAD_ZONE_BOARD);
  const markup = findOne(DEAD_ZONE).outerHTML;

  // FR-123-3, TD-123-1.
  expect(markup).not.toMatch(
    /<(image|feImage|img|picture|video|canvas|foreignObject|iframe|object|embed)\b/i,
  );
  // FR-123-3, TD-123-1: the drawing points only at its own parts, such as a gradient.
  expect(markup).not.toMatch(/href="(?!#)|url\((?!['"]?#|&quot;#|&#x27;#)/i);
  // FR-123-3.
  expect(markup).not.toMatch(
    /<(animate|animateMotion|animateTransform|set)\b|@keyframes|\b(animation|transition)(-[a-z]+)?\s*[:=]/i,
  );
});
