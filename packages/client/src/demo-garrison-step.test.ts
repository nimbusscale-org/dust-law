// @vitest-environment jsdom
import type { GameState } from "@dust-law/engine/src/game-state.js";
import type { GarrisonChoice } from "@dust-law/engine/src/garrison.js";
import { cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import {
  expectedDecisions,
  expectedPlayers,
  openBeforeLastTurn,
  segmentName,
  shownCurrentPlayers,
  shownDecisions,
  shownPlayers,
  takeActionOnPage,
} from "./demo-page-play.test-helper.js";
import {
  askedChoiceIn,
  findGame,
  garrisonActionsIn,
  type Strategy,
  type Turn,
} from "./demo-playthrough.test-helper.js";
import {
  findButton,
  findButtons,
  findOne,
  valuesOf,
} from "./page-queries.test-helper.js";

// Judges on the board lead to garrison choices.
const JUDGES_FIRST: Omit<Strategy, "chooseGarrison"> = {
  segmentsToTry: (deployable) => deployable,
  rankTurn: ({ after }) =>
    after.deployedEnforcers.filter(
      ({ segment, isGarrison }) =>
        segment.type === "bastion" && isGarrison !== true,
    ).length,
};

function askedChoicesIn(turn: Turn): readonly GarrisonChoice[] {
  return garrisonActionsIn(turn).flatMap(
    ({ before }) => askedChoiceIn(before) ?? [],
  );
}

// Each enforcer on the board, with "garrison" after the ones marked as garrisons.
function shownEnforcers(): string[] {
  return [...document.querySelectorAll("[data-enforcer]")]
    .map((enforcer) => {
      const mark = enforcer.hasAttribute("data-garrison") ? " garrison" : "";
      return `${enforcer.getAttribute("data-enforcer") ?? ""}${mark}`;
    })
    .toSorted();
}

function expectedEnforcers({ deployedEnforcers }: GameState): string[] {
  return deployedEnforcers
    .map(
      ({ segment, isGarrison }) =>
        `${segmentName(segment)}${isGarrison === true ? " garrison" : ""}`,
    )
    .toSorted();
}

afterEach(cleanup);

it.each([
  {
    played: "one of their judges to leave",
    firstSeed: 88,
    chooseGarrison: ({ enforcerSegments }: GarrisonChoice) =>
      enforcerSegments.at(-1),
    isWanted: (choices: readonly GarrisonChoice[]) =>
      choices.some(({ enforcerSegments }) => enforcerSegments.length > 1),
  },
  {
    played: "no garrison",
    firstSeed: 1,
    chooseGarrison: () => undefined,
    isWanted: (choices: readonly GarrisonChoice[]) => choices.length > 0,
  },
  {
    played: "in turn, when several players are asked",
    firstSeed: 18,
    chooseGarrison: (
      { enforcerSegments }: GarrisonChoice,
      choiceIndex: number,
    ) => (choiceIndex % 2 === 0 ? enforcerSegments[0] : undefined),
    isWanted: (choices: readonly GarrisonChoice[]) =>
      new Set(choices.map(({ playerId }) => playerId)).size > 1,
  },
])("the garrison step lets players choose $played", (wanted) => {
  const game = findGame(
    wanted.firstSeed,
    { ...JUDGES_FIRST, chooseGarrison: wanted.chooseGarrison },
    (turn) => wanted.isWanted(askedChoicesIn(turn)),
  );
  const { takenActions, after, scoredFeatures } = game.lastTurn;
  const garrisonActions = garrisonActionsIn(game.lastTurn);
  openBeforeLastTurn(game);
  takenActions
    .filter((taken) => !garrisonActions.includes(taken))
    .forEach(({ action }) => {
      takeActionOnPage(action);
    });

  for (const [index, { before, action }] of garrisonActions.entries()) {
    const { playerId } = action;
    // FR-71.
    expect(valuesOf("data-garrison-asked")).toEqual([playerId]);
    expect(findOne("[data-garrison-asked]").textContent).toContain(playerId);
    // FR-70.
    expect(valuesOf("data-garrison-choice")).toEqual(
      askedChoiceIn(before)?.enforcerSegments.map(segmentName).toSorted(),
    );
    expect(findButtons("No garrison")).toHaveLength(1);
    // FR-73: each decision shows as soon as it's made.
    expect(shownDecisions()).toEqual(
      expectedDecisions(garrisonActions.slice(0, index)),
    );
    // FR-70: the bastion isn't scored yet.
    expect(valuesOf("data-scored-feature")).toEqual([]);
    expect(shownPlayers()).toEqual(expectedPlayers(before));
    // FR-121: the turn goes on until its last choice is made.
    expect(shownCurrentPlayers()).toEqual([takenActions[0]?.action.playerId]);
    // FR-97: no tile is picked, so there's none to lay or rotate.
    expect(valuesOf("data-highlighted-space")).toEqual([]);
    expect(valuesOf("data-picked-tile")).toEqual([]);
    expect(findButton("Rotate").disabled).toBe(true);
    // FR-99: the deploy step is over.
    expect(findButtons("Skip")).toEqual([]);
    expect(valuesOf("data-deployable-segment")).toEqual([]);

    takeActionOnPage(action);
  }

  // FR-73.
  expect(shownDecisions()).toEqual(expectedDecisions(garrisonActions));
  // FR-102.
  expect(valuesOf("data-scored-feature")).toEqual(
    scoredFeatures.map(({ type }) => type).toSorted(),
  );
  // FR-69, FR-75, FR-128: a garrison stays, marked as one, and the other judges go back.
  expect(shownEnforcers()).toEqual(expectedEnforcers(after));
  expect(shownPlayers()).toEqual(expectedPlayers(after));
  // FR-121: the last choice is made, so the next player's turn starts.
  expect(shownCurrentPlayers()).toEqual([after.currentPlayerId]);
  expect(valuesOf("data-garrison-asked")).toEqual([]);
  expect(valuesOf("data-garrison-choice")).toEqual([]);
  expect(findButtons("No garrison")).toEqual([]);
});
