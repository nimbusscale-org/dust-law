import { spaceKey } from "@dust-law/engine/src/board.js";
import type { Action } from "@dust-law/engine/src/engine.js";
import type {
  EnforcerSegment,
  GameState,
} from "@dust-law/engine/src/game-state.js";
import { fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { DemoPage } from "./demo-page.js";
import {
  DEMO_SETUP,
  type Game,
  type Turn,
} from "./demo-playthrough.test-helper.js";
import { findButton, findOne } from "./page-queries.test-helper.js";

const NAMES = ["Red", "Blue", "Green"];

export function segmentName({ space, type, index }: EnforcerSegment): string {
  const place = type === "outpost" ? type : `${type}-${String(index)}`;
  return `${spaceKey(space)} ${place}`;
}

export function takeActionOnPage(action: Action): void {
  switch (action.type) {
    case "lay":
      fireEvent.click(
        findOne(`[data-hand-tile="${String(action.handIndex)}"]`),
      );
      for (let turned = 0; turned < action.rotation; turned += 90) {
        fireEvent.click(findButton("Rotate"));
      }
      fireEvent.click(
        findOne(`[data-highlighted-space="${spaceKey(action.space)}"]`),
      );
      break;
    case "discard":
      fireEvent.click(
        findOne(`[data-hand-tile="${String(action.handIndex)}"]`),
      );
      break;
    case "deploy":
      fireEvent.click(
        findOne(`[data-deployable-segment="${segmentName(action.segment)}"]`),
      );
      break;
    case "skipDeploy":
      fireEvent.click(findButton("Skip"));
      break;
    case "leaveGarrison":
      fireEvent.click(
        findOne(`[data-garrison-choice="${segmentName(action.segment)}"]`),
      );
      break;
    case "skipGarrison":
      fireEvent.click(findButton("No garrison"));
      break;
  }
}

export function playOnPage(turns: readonly Turn[]): void {
  for (const { takenActions } of turns) {
    for (const { action } of takenActions) {
      takeActionOnPage(action);
    }
  }
}

export function openPage(seed: number): void {
  render(
    createElement(DemoPage, {
      seed,
      tilesPerPlayer: DEMO_SETUP.tilesPerPlayer,
    }),
  );
}

// Opens the demo and plays the game up to its last turn.
export function openBeforeLastTurn({ seed, turns }: Game): void {
  openPage(seed);
  playOnPage(turns.slice(0, -1));
}

export function openAndPlay({ seed, turns }: Game): void {
  openPage(seed);
  playOnPage(turns);
}

// Each player's enforcer supply, then their points total.
export function shownPlayers(): string[] {
  return NAMES.map((name) => {
    const [supply, points] = ["data-enforcer-supply", "data-points-total"].map(
      (attribute) => findOne(`[data-player="${name}"] [${attribute}]`),
    );
    return `${name}: ${supply?.textContent.trim() ?? ""}, ${points?.textContent.trim() ?? ""}`;
  });
}

export function expectedPlayers({ players }: GameState): string[] {
  return NAMES.flatMap((name) =>
    players
      .filter(({ id }) => id === name)
      .map(
        ({ id, enforcerSupply, pointsTotal }) =>
          `${id}: ${String(enforcerSupply)}, ${String(pointsTotal)}`,
      ),
  );
}

export function shownCurrentPlayers(): (string | null)[] {
  return [
    ...document.querySelectorAll('[data-player][aria-current="true"]'),
  ].map((element) => element.getAttribute("data-player"));
}

// Each decision about a garrison, by the player's name.
export function shownDecisions(): string[] {
  return [...document.querySelectorAll("[data-garrison-decision]")]
    .map((decision) => {
      const words = /left (a|no) garrison/i.exec(decision.textContent);
      const name = decision.getAttribute("data-garrison-decision") ?? "";
      return `${name} ${words?.[0].toLowerCase() ?? ""}`;
    })
    .toSorted();
}

export function expectedDecisions(
  garrisonActions: readonly { readonly action: Action }[],
): string[] {
  return garrisonActions
    .map(
      ({ action: { playerId, type } }) =>
        `${playerId} left ${type === "skipGarrison" ? "no" : "a"} garrison`,
    )
    .toSorted();
}
