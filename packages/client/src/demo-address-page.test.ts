// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { DemoAddressPage } from "./demo-address-page.js";
import { findOne } from "./page-queries.test-helper.js";

const PLAYER_COUNT = 3;
const STARTING_HAND_TILES = 2;

function openAddress(search: string): void {
  render(createElement(DemoAddressPage, { seed: 1, search }));
}

afterEach(cleanup);

it.each([
  { search: "", tilesPerPlayer: 20 },
  { search: "?tiles=10", tilesPerPlayer: 10 },
  { search: "?tiles=15", tilesPerPlayer: 15 },
  { search: "?tiles=40", tilesPerPlayer: 40 },
])(
  'the address "$search" starts a game of $tilesPerPlayer tiles per player',
  ({ search, tilesPerPlayer }) => {
    openAddress(search);

    // FR-14, FR-16, FR-38, FR-124-1.
    expect(findOne("[data-tile-supply]").textContent.trim()).toBe(
      String(PLAYER_COUNT * (tilesPerPlayer - STARTING_HAND_TILES)),
    );
    expect(document.querySelectorAll("svg[data-board]")).toHaveLength(1);
  },
);

it.each([
  "?tiles=9",
  "?tiles=41",
  "?tiles=10.5",
  "?tiles=abc",
  "?tiles=",
  // Number() reads each of these as a whole number from 10 to 40.
  "?tiles=2e1",
  "?tiles=0x14",
  "?tiles=20.0",
  "?tiles=%2B20",
  "?tiles=%2020",
])('the address "%s" shows a message and no game', (search) => {
  openAddress(search);

  // CS-6: the demo refuses tiles per player that aren't a whole number from 10 to 40, written in
  // digits alone.
  const message = document.body.textContent;
  expect(message).toMatch(/tiles per player/i);
  expect(message).toMatch(/whole number/i);
  expect(message).toMatch(/\b10\b.*\b40\b/);
  expect(
    document.querySelectorAll("[data-tile-supply], svg[data-board]"),
  ).toHaveLength(0);
});
