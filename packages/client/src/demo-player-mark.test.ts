// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import { findButton, findButtons } from "./page-queries.test-helper.js";

const CSS_COLORS = new Map([
  ["Red", "rgb(214, 39, 40)"],
  ["Blue", "rgb(31, 119, 180)"],
  ["Green", "rgb(44, 160, 44)"],
]);
// This seed's game soon shows a name in each of PLACES.
const SEED = 12;
const MOST_CHOICES = 60;

// The places a name has to have shown in before the test ends. Every name on the page is checked,
// wherever it is.
const PLACES = [
  "[data-player]",
  ".demo-choice",
  "[data-garrison-asked]",
  "[data-garrison-decision]",
  "[data-scored-feature]",
  "[data-last-claimed-bounty]",
  "[data-bounty-claimed-by]",
];

function findNames(): { name: string; element: Element }[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const names: { name: string; element: Element }[] = [];
  while (walker.nextNode() !== null) {
    const { textContent, parentElement } = walker.currentNode;
    const name = textContent?.trim() ?? "";
    if (CSS_COLORS.has(name) && parentElement !== null) {
      names.push({ name, element: parentElement });
    }
  }
  return names;
}

function markColorsBeside(element: Element): string[] {
  const marks =
    element
      .closest("[data-player-name]")
      ?.querySelectorAll("[data-player-mark]") ?? [];
  return [...marks].map((mark) => getComputedStyle(mark).backgroundColor);
}

function clickLast(selector: string): boolean {
  const element = [...document.querySelectorAll(selector)].at(-1);
  if (element !== undefined) {
    fireEvent.click(element);
  }
  return element !== undefined;
}

function makeNextChoice(): void {
  if (
    clickLast("[data-garrison-choice]") ||
    clickLast("[data-deployable-segment]") ||
    clickLast("[data-highlighted-space]")
  ) {
    return;
  }
  const [skip] = findButtons("Skip");
  fireEvent.click(skip ?? findButton("Rotate"));
}

afterEach(cleanup);

it("each name on the page is in the page's text color, beside a mark in the player color", () => {
  render(createElement(DemoPage, { seed: SEED }));
  const placesSeen = new Set<string>();

  for (
    let choices = 0;
    choices < MOST_CHOICES && placesSeen.size < PLACES.length;
    choices += 1
  ) {
    const names = findNames();
    // FR-111-4, FR-111-3: each name is in the page's text color, since a light player color wouldn't
    // have enough contrast.
    expect(
      names.map(({ name, element }) => ({
        name,
        markColors: markColorsBeside(element),
        textColor: getComputedStyle(element).color,
      })),
    ).toEqual(
      names.map(({ name }) => ({
        name,
        markColors: [CSS_COLORS.get(name)],
        textColor: getComputedStyle(document.body).color,
      })),
    );
    PLACES.filter((place) =>
      names.some(({ element }) => element.closest(place) !== null),
    ).forEach((place) => placesSeen.add(place));
    makeNextChoice();
  }

  // FR-111-4: the game above showed a name in each of these places.
  expect(PLACES.filter((place) => !placesSeen.has(place))).toEqual([]);
});
