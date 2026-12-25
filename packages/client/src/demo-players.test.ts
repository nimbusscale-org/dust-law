// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";

const PLAYERS = [{ name: "Red" }, { name: "Blue" }, { name: "Green" }];

function findPlayer(name: string): Element {
  const [player, ...others] = document.querySelectorAll(
    `[data-player="${name}"]`,
  );
  if (player === undefined || others.length > 0) {
    throw new Error(`Expected exactly one player named "${name}".`);
  }
  return player;
}

beforeEach(() => {
  render(createElement(DemoPage, { seed: 1 }));
});

afterEach(cleanup);

describe.each(PLAYERS)("$name, when the demo opens", ({ name }) => {
  it("has 7 enforcers in their supply and no points", () => {
    const player = findPlayer(name);

    // FR-100.
    expect(
      player.querySelector("[data-enforcer-supply]")?.textContent.trim(),
    ).toBe("7");
    // FR-100.
    expect(
      player.querySelector("[data-points-total]")?.textContent.trim(),
    ).toBe("0");
  });
});

it("opens with three players, on Red's turn", () => {
  const players = [...document.querySelectorAll("[data-player]")];

  // FR-100.
  expect(players).toHaveLength(PLAYERS.length);
  // FR-100.
  expect(
    players
      .filter((player) => player.getAttribute("aria-current") === "true")
      .map((player) => player.getAttribute("data-player")),
  ).toEqual(["Red"]);
});
