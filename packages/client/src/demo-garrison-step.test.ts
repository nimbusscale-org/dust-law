// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  spaceKey,
  type Space,
} from "@dust-law/engine/src/board.js";
import {
  deployEnforcer,
  findDeployableSegments,
} from "@dust-law/engine/src/deploy.js";
import type {
  EnforcerSegment,
  GameState,
} from "@dust-law/engine/src/game-state.js";
import {
  findGarrisonChoices,
  leaveGarrison,
  type GarrisonChoice,
} from "@dust-law/engine/src/garrison.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import type { Rotation } from "@dust-law/engine/src/rotation.js";
import {
  scoreLaidTile,
  type LaidTileScoring,
} from "@dust-law/engine/src/score.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { drawTile } from "@dust-law/engine/src/tile-generator.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";

const NAMES = ["Red", "Blue", "Green"];
const SEEDS_TO_TRY = 200;
const MOST_TURNS = 24;

interface Decision {
  readonly choice: GarrisonChoice;
  // Left out when the player leaves no garrison.
  readonly left: EnforcerSegment | undefined;
}

// Its game state is the one after scoring.
interface Turn extends LaidTileScoring {
  readonly laidSpace: Space;
  readonly rotation: Rotation;
  // Left out when the player has nothing to deploy on.
  readonly chosen: EnforcerSegment | undefined;
  readonly deployed: GameState;
  readonly decisions: readonly Decision[];
}

type ChooseGarrison = (
  choice: GarrisonChoice,
  choiceIndex: number,
) => EnforcerSegment | undefined;

interface Game {
  readonly seed: number;
  readonly turns: readonly Turn[];
  readonly lastTurn: Turn;
}

function startState(): GameState {
  const shape = shapeCatalog.shapes.find(({ id }) => id === "open");
  if (shape === undefined) {
    throw new Error('The shape catalog has no shape "open".');
  }
  return {
    board: layTile(emptyBoard, { x: 0, y: 0 }, shape.tile, 0),
    players: NAMES.map((id) => ({ id, enforcerSupply: 7, pointsTotal: 0 })),
    deployedEnforcers: [],
  };
}

function nameAt(turnIndex: number): string {
  return NAMES[turnIndex % NAMES.length] ?? "";
}

function applyDecisions(
  deployed: GameState,
  laidSpace: Space,
  decisions: readonly Decision[],
): GameState {
  let decided = deployed;
  for (const { choice, left } of decisions) {
    const leaving = left && { ...choice, laidSpace, segment: left };
    decided = (leaving && leaveGarrison(decided, leaving)) ?? decided;
  }
  return decided;
}

// Each way the turn could go, played with the engine alone.
function* possibleTurns(
  state: GameState,
  tile: Tile,
  turnIndex: number,
  chooseGarrison: ChooseGarrison,
): Generator<Turn, void> {
  const playerId = nameAt(turnIndex);
  for (const placement of findPlacements(state.board, tile)) {
    const { space: laidSpace, rotation } = placement;
    const board = layTile(state.board, laidSpace, tile, rotation);
    const laid = { ...state, board };
    const deployable = findDeployableSegments(laid, playerId, laidSpace);
    for (const chosen of deployable.length > 0 ? deployable : [undefined]) {
      const deployment = chosen && { playerId, laidSpace, segment: chosen };
      const deployed = (deployment && deployEnforcer(laid, deployment)) ?? laid;
      const decisions = findGarrisonChoices(deployed, playerId, laidSpace).map(
        (choice, index) => ({ choice, left: chooseGarrison(choice, index) }),
      );
      const scoring = scoreLaidTile(
        applyDecisions(deployed, laidSpace, decisions),
        laidSpace,
      );
      yield { laidSpace, rotation, chosen, deployed, decisions, ...scoring };
    }
  }
}

// Judges on the board lead to garrison choices.
function countJudges({ gameState }: Turn): number {
  return gameState.deployedEnforcers.filter(
    ({ segment, isGarrison }) =>
      segment.type === "bastion" && isGarrison !== true,
  ).length;
}

// A game is searched for, not written out, so a change to the shape catalog doesn't leave a test
// with draws that can't show what it checks. The game ends with the turn that's wanted.
function findGame(
  chooseGarrison: ChooseGarrison,
  isWanted: (turn: Turn) => boolean,
): Game {
  for (let seed = 1; seed <= SEEDS_TO_TRY; seed += 1) {
    const generator = createRandomNumberGenerator(seed);
    let state = startState();
    const turns: Turn[] = [];
    while (turns.length < MOST_TURNS) {
      const tile = drawTile(state.board, generator);
      const options = [
        ...possibleTurns(state, tile, turns.length, chooseGarrison),
      ];
      const wanted = options.find(isWanted);
      if (wanted !== undefined) {
        return { seed, turns: [...turns, wanted], lastTurn: wanted };
      }
      const best = options.reduce((one, other) =>
        countJudges(other) > countJudges(one) ? other : one,
      );
      turns.push(best);
      state = best.gameState;
    }
  }
  throw new Error("No seed gives the game this test needs.");
}

function segmentName({ space, type, index }: EnforcerSegment): string {
  const place = type === "outpost" ? type : `${type}-${String(index)}`;
  return `${spaceKey(space)} ${place}`;
}

function findButtons(name: string): HTMLButtonElement[] {
  return [...document.querySelectorAll("button")].filter(
    (button) => button.textContent.trim() === name,
  );
}

function findButton(name: string): HTMLButtonElement {
  const [button] = findButtons(name);
  if (button === undefined) {
    throw new Error(`The page has no button named "${name}".`);
  }
  return button;
}

function findOne(selector: string): Element {
  const [element, ...others] = document.querySelectorAll(selector);
  if (element === undefined || others.length > 0) {
    throw new Error(`Expected exactly one ${selector}.`);
  }
  return element;
}

function valuesOf(attribute: string, condition = ""): (string | null)[] {
  return [...document.querySelectorAll(`[${attribute}]${condition}`)]
    .map((element) => element.getAttribute(attribute))
    .toSorted();
}

function layAndDeployOnPage({ laidSpace, rotation, chosen }: Turn): void {
  for (let turned = 0; turned < rotation; turned += 90) {
    fireEvent.click(findButton("Rotate"));
  }
  fireEvent.click(findOne(`[data-highlighted-space="${spaceKey(laidSpace)}"]`));
  if (chosen !== undefined) {
    fireEvent.click(
      findOne(`[data-deployable-segment="${segmentName(chosen)}"]`),
    );
  }
}

function decideOnPage({ left }: Decision): void {
  fireEvent.click(
    left === undefined
      ? findButton("No garrison")
      : findOne(`[data-garrison-choice="${segmentName(left)}"]`),
  );
}

// Opens the demo and plays the game up to its last turn.
function openBeforeLastTurn({ seed, turns }: Game): void {
  render(createElement(DemoPage, { seed }));
  for (const turn of turns.slice(0, -1)) {
    layAndDeployOnPage(turn);
    turn.decisions.forEach(decideOnPage);
  }
}

// Each player's enforcer supply, then their points total.
function shownPlayers(): string[] {
  return NAMES.map((name) => {
    const [supply, points] = ["data-enforcer-supply", "data-points-total"].map(
      (attribute) => findOne(`[data-player="${name}"] [${attribute}]`),
    );
    return `${name}: ${supply?.textContent.trim() ?? ""}, ${points?.textContent.trim() ?? ""}`;
  });
}

function expectedPlayers({ players }: GameState): string[] {
  return players.map(
    ({ id, enforcerSupply, pointsTotal }) =>
      `${id}: ${String(enforcerSupply)}, ${String(pointsTotal)}`,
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

function shownDecisions(): string[] {
  return [...document.querySelectorAll("[data-garrison-decision]")]
    .map((decision) => {
      const words = /left (a|no) garrison/i.exec(decision.textContent);
      const name = decision.getAttribute("data-garrison-decision") ?? "";
      return `${name} ${words?.[0].toLowerCase() ?? ""}`;
    })
    .toSorted();
}

function expectedDecision({ choice: { playerId }, left }: Decision): string {
  return `${playerId} left ${left === undefined ? "no" : "a"} garrison`;
}

afterEach(cleanup);

it.each([
  {
    played: "one of their judges to leave",
    chooseGarrison: ({ judgeSegments }: GarrisonChoice) => judgeSegments.at(-1),
    isWanted: ({ decisions }: Turn) =>
      decisions.some(({ choice }) => choice.judgeSegments.length > 1),
  },
  {
    played: "no garrison",
    chooseGarrison: () => undefined,
    isWanted: ({ decisions }: Turn) => decisions.length > 0,
  },
  {
    played: "in turn, when several players are asked",
    chooseGarrison: ({ judgeSegments }: GarrisonChoice, choiceIndex: number) =>
      choiceIndex % 2 === 0 ? judgeSegments[0] : undefined,
    isWanted: (turn: Turn) =>
      new Set(turn.decisions.map(({ choice }) => choice.playerId)).size > 1,
  },
])("the garrison step lets players choose $played", (wanted) => {
  const game = findGame(wanted.chooseGarrison, wanted.isWanted);
  const { lastTurn } = game;
  openBeforeLastTurn(game);
  layAndDeployOnPage(lastTurn);

  for (const [index, decision] of lastTurn.decisions.entries()) {
    const { playerId, judgeSegments } = decision.choice;
    // FR-71.
    expect(valuesOf("data-garrison-asked")).toEqual([playerId]);
    expect(findOne("[data-garrison-asked]").textContent).toContain(playerId);
    // FR-70.
    expect(valuesOf("data-garrison-choice")).toEqual(
      judgeSegments.map(segmentName).toSorted(),
    );
    expect(findButtons("No garrison")).toHaveLength(1);
    // FR-73: each decision shows as soon as it's made.
    expect(shownDecisions()).toEqual(
      lastTurn.decisions.slice(0, index).map(expectedDecision).toSorted(),
    );
    // FR-70: the bastion isn't scored yet.
    expect(valuesOf("data-scored-feature")).toEqual([]);
    expect(shownPlayers()).toEqual(expectedPlayers(lastTurn.deployed));
    // FR-121: the turn goes on until its last choice is made.
    expect(valuesOf("data-player", '[aria-current="true"]')).toEqual([
      nameAt(game.turns.length - 1),
    ]);
    // FR-97: no tile is picked, so there's none to lay, rotate or replace.
    expect(valuesOf("data-highlighted-space")).toEqual([]);
    expect(valuesOf("data-picked-tile")).toEqual([]);
    expect(findButton("Rotate").disabled).toBe(true);
    expect(findButton("Draw another tile").disabled).toBe(true);
    // FR-99: the deploy step is over.
    expect(findButtons("Skip")).toEqual([]);
    expect(valuesOf("data-deployable-segment")).toEqual([]);

    decideOnPage(decision);
  }

  // FR-73.
  expect(shownDecisions()).toEqual(
    lastTurn.decisions.map(expectedDecision).toSorted(),
  );
  // FR-102.
  expect(valuesOf("data-scored-feature")).toEqual(
    lastTurn.scoredFeatures.map(({ type }) => type).toSorted(),
  );
  // FR-69, FR-75, FR-128: a garrison stays, marked as one, and the other judges go back.
  expect(shownEnforcers()).toEqual(expectedEnforcers(lastTurn.gameState));
  expect(shownPlayers()).toEqual(expectedPlayers(lastTurn.gameState));
  // FR-121: the last choice is made, so the next player's turn starts.
  expect(valuesOf("data-player", '[aria-current="true"]')).toEqual([
    nameAt(game.turns.length),
  ]);
  expect(valuesOf("data-garrison-asked")).toEqual([]);
  expect(valuesOf("data-garrison-choice")).toEqual([]);
  expect(findButtons("No garrison")).toEqual([]);
});
