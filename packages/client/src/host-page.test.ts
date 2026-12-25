// @vitest-environment jsdom
import type {
  StartGameAnswer,
  StartGameMessage,
} from "@dust-law/server/src/messages.js";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { HostPage } from "./host-page.js";
import {
  findButton,
  findButtons,
  findOne,
  valuesOf,
} from "./page-queries.test-helper.js";

const APP_ADDRESS = "http://dust.test/";

type Answerer = (message: StartGameMessage) => Promise<StartGameAnswer>;

// Answers as the server does when it starts the game.
const startEveryGame: Answerer = ({ players }) =>
  Promise.resolve({
    isStarted: true,
    playerLinks: players.map(({ displayName }, index) => ({
      playerId: displayName,
      linkCode: `code-${String(index)}`,
    })),
  });

afterEach(cleanup);

// Gives the messages the page sends, in sequence.
function openHostPage(
  answer: Answerer = startEveryGame,
): readonly StartGameMessage[] {
  const messages: StartGameMessage[] = [];
  render(
    createElement(HostPage, {
      appAddress: APP_ADDRESS,
      startGameOnServer: (message: StartGameMessage) => {
        messages.push(message);
        return answer(message);
      },
    }),
  );
  return messages;
}

function rowSelector(place: number): string {
  return `[data-setup-player="${String(place)}"]`;
}

function type(selector: string, text: string): void {
  fireEvent.change(findOne(selector), { target: { value: text } });
}

function typeName(place: number, displayName: string): void {
  type(`${rowSelector(place)} [data-display-name]`, displayName);
}

function pickColor(place: number, playerColor: string): void {
  fireEvent.click(
    findOne(`${rowSelector(place)} [data-color-choice="${playerColor}"]`),
  );
}

function addPlayer(displayName: string): void {
  const place = shownRows().length;
  fireEvent.click(findButton("Add player"));
  typeName(place, displayName);
}

function openWithPlayers(
  displayNames: readonly string[],
  answer?: Answerer,
): readonly StartGameMessage[] {
  const messages = openHostPage(answer);
  const [hostName = "", ...others] = displayNames;
  typeName(0, hostName);
  others.forEach(addPlayer);
  return messages;
}

function colorChoicesIn(place: number, state = ""): (string | null)[] {
  return [
    ...document.querySelectorAll(
      `${rowSelector(place)} [data-color-choice]${state}`,
    ),
  ].map((button) => button.getAttribute("data-color-choice"));
}

function shownRows() {
  return [...document.querySelectorAll("[data-setup-player]")].map(
    (row, place) => ({
      place: row.getAttribute("data-setup-player"),
      displayName: row.querySelector<HTMLInputElement>(
        "input[data-display-name]",
      )?.value,
      playerColor: colorChoicesIn(place, '[aria-pressed="true"]').join(),
    }),
  );
}

function countProblems(): number {
  return document.querySelectorAll("[data-setup-problem]").length;
}

function isStartOffered(): boolean {
  return !findButton("Start game").disabled;
}

describe("the setup screen", () => {
  it("opens with the host's own row, and marks only that one as theirs", () => {
    openHostPage();
    const [firstColor] = colorChoicesIn(0);
    // FR-5, FR-123.
    expect(shownRows()).toEqual([
      { place: "0", displayName: "", playerColor: firstColor },
    ]);

    addPlayer("Bo");
    // FR-119-1.
    expect(findOne(rowSelector(0)).textContent).toContain("You");
    expect(findOne(rowSelector(1)).textContent).not.toContain("You");
    // FR-130.
    expect(document.body.textContent).not.toMatch(/host/i);
  });

  it("lets the host add players, up to 5 in all, each with a color of their own", () => {
    openWithPlayers(["Ada"]);
    // The first color is taken again once the host gives it up.
    const [first = "", second = "", third = "", fourth = "", fifth = ""] =
      colorChoicesIn(0).map(String);
    pickColor(0, third);
    ["Bo", "Cy", "Di"].forEach(addPlayer);
    expect(findButton("Add player").disabled).toBe(false);
    addPlayer("Ed");

    // FR-104, FR-126.
    expect(shownRows()).toEqual([
      { place: "0", displayName: "Ada", playerColor: third },
      { place: "1", displayName: "Bo", playerColor: first },
      { place: "2", displayName: "Cy", playerColor: second },
      { place: "3", displayName: "Di", playerColor: fourth },
      { place: "4", displayName: "Ed", playerColor: fifth },
    ]);
    // FR-105.
    expect(findButton("Add player").disabled).toBe(true);
  });

  it("offers each player the same 8 colors, except the ones other players have", () => {
    openWithPlayers(["Ada", "Bo"]);
    pickColor(0, "teal");
    pickColor(1, "pink");

    for (const place of [0, 1]) {
      // FR-107.
      expect(colorChoicesIn(place).toSorted()).toEqual([
        "blue",
        "brown",
        "green",
        "orange",
        "pink",
        "purple",
        "red",
        "teal",
      ]);
    }
    // FR-126.
    expect(colorChoicesIn(0, ":disabled")).toEqual(["pink"]);
    expect(colorChoicesIn(1, ":disabled")).toEqual(["teal"]);
  });

  it("lets the host change any player, and remove any but themselves", () => {
    openWithPlayers(["Ada", "Bo", "Cy"]);
    typeName(0, "Ann");
    pickColor(0, "brown");
    typeName(2, "Cleo");
    pickColor(2, "orange");

    // FR-125.
    expect(findButtons("Remove")).toHaveLength(2);
    expect(findOne(rowSelector(0)).textContent).not.toMatch(/remove/i);
    fireEvent.click(findButton("Remove"));
    // FR-124, FR-125.
    expect(shownRows()).toEqual([
      { place: "0", displayName: "Ann", playerColor: "brown" },
      { place: "1", displayName: "Cleo", playerColor: "orange" },
    ]);
  });
});

describe("the rules for a game setup", () => {
  it.each([
    { rule: "names of 1 character", names: ["A", "B"] },
    // Each of these characters counts as 2 in the text's length.
    {
      rule: "a name of 20 characters outside the basic plane",
      names: ["Ada", "\u{1F335}".repeat(20)],
    },
    {
      rule: "a name whose composed form has 20 characters",
      names: ["Ada", "é".repeat(20)],
    },
    { rule: "a space inside a name", names: ["Ada", "Bo Lee"] },
    { rule: "names that differ only in case", names: ["Ada", "ada"] },
    { rule: "5 players", names: ["A", "B", "C", "D", "E"] },
    { rule: "10 tiles per player", tilesPerPlayer: "10" },
    { rule: "40 tiles per player", tilesPerPlayer: "40" },
  ])("allow $rule", ({ names = ["Ada", "Bo"], tilesPerPlayer = "20" }) => {
    openWithPlayers(names);
    type("input[data-tiles-per-player]", tilesPerPlayer);

    // FR-11, FR-13, FR-106, FR-116-1.
    expect({ offered: isStartOffered(), problems: countProblems() }).toEqual({
      offered: true,
      problems: 0,
    });
  });

  it.each([
    { rule: "1 player", names: ["Ada"] },
    { rule: "an empty name", names: ["Ada", ""] },
    { rule: "a name of 21 characters", names: ["Ada", "B".repeat(21)] },
    { rule: "a space before a name", names: ["Ada", " Bo"] },
    { rule: "a space after a name", names: ["Ada ", "Bo"] },
    { rule: "a name nobody can see", names: ["Ada", "​​"] },
    { rule: "two players with one name", names: ["Ada", "Ada"] },
    {
      rule: "one name in two forms",
      names: ["René", "René"],
    },
    { rule: "9 tiles per player", tilesPerPlayer: "9" },
    { rule: "41 tiles per player", tilesPerPlayer: "41" },
    { rule: "half a tile", tilesPerPlayer: "10.5" },
  ])(
    "refuse $rule, and say what to fix",
    ({ names = ["Ada", "Bo"], tilesPerPlayer = "20" }) => {
      const messages = openWithPlayers(names);
      type("input[data-tiles-per-player]", tilesPerPlayer);

      // FR-11, FR-13, FR-106, FR-116-1, FR-116-2, FR-116-3.
      expect(isStartOffered()).toBe(false);
      expect(countProblems()).toBeGreaterThan(0);
      expect(
        document.querySelector("[data-setup-problem]")?.textContent.trim(),
      ).not.toBe("");
      fireEvent.click(findButton("Start game"));
      expect(messages).toEqual([]);
    },
  );

  it("say what to fix for each broken rule, until it's fixed", () => {
    openWithPlayers(["Ada", "Ada"]);
    type("input[data-tiles-per-player]", "9");
    // FR-11, FR-106.
    expect(countProblems()).toBe(2);

    typeName(1, "Bo");
    // FR-11, FR-106.
    expect(countProblems()).toBe(1);
    type("input[data-tiles-per-player]", "15");
    // FR-11, FR-106.
    expect(countProblems()).toBe(0);
    expect(isStartOffered()).toBe(true);
  });
});

describe("starting the game", () => {
  it("sends the setup, with 20 tiles per player when the host set none", async () => {
    const messages = openWithPlayers(["Ada", "René"]);
    pickColor(1, "purple");
    const hostColor = shownRows()[0]?.playerColor;
    fireEvent.click(findButton("Start game"));

    await waitFor(() => findOne('[data-player-link="Ada"]'));
    // FR-12, FR-104, FR-123, FR-116-3: the name goes in its composed form.
    expect(messages).toEqual([
      {
        players: [
          { displayName: "Ada", playerColor: hostColor },
          { displayName: "René", playerColor: "purple" },
        ],
        tilesPerPlayer: 20,
      },
    ]);
  });

  it("sends the tiles per player the host set", async () => {
    const messages = openWithPlayers(["Ada", "Bo"]);
    type("input[data-tiles-per-player]", "33");
    fireEvent.click(findButton("Start game"));

    await waitFor(() => findOne('[data-player-link="Ada"]'));
    // FR-11.
    expect(messages.map(({ tilesPerPlayer }) => tilesPerPlayer)).toEqual([33]);
  });

  it("shows the player links in place of the setup screen", async () => {
    openWithPlayers(["Ada", "René"]);
    fireEvent.click(findButton("Start game"));

    const hostLink = await waitFor(() => findOne('[data-player-link="Ada"]'));
    const otherLink = findOne('[data-player-link="René"]');
    // FR-109.
    expect(
      [hostLink, otherLink].map((link) => link.getAttribute("href")),
    ).toEqual([`${APP_ADDRESS}?link=code-0`, `${APP_ADDRESS}?link=code-1`]);
    expect(hostLink.parentElement?.textContent).toContain("You");
    expect(otherLink.parentElement?.textContent).not.toContain("You");
    expect(valuesOf("data-setup-player")).toEqual([]);
    // FR-130.
    expect(document.body.textContent).not.toMatch(/host/i);
  });

  it.each([
    {
      failure: "refuses",
      answer: () => Promise.resolve({ isStarted: false } as const),
    },
    {
      failure: "doesn't answer",
      answer: () => Promise.reject(new Error("timeout")),
    },
  ])(
    "says so when the server $failure, and keeps the setup for another try",
    async ({ answer }) => {
      const answers: Answerer[] = [answer, startEveryGame];
      const messages = openWithPlayers(["Ada", "Bo"], (message) =>
        (answers.shift() ?? startEveryGame)(message),
      );
      pickColor(1, "teal");
      type("input[data-tiles-per-player]", "12");
      const rows = shownRows();
      fireEvent.click(findButton("Start game"));

      await waitFor(() => findOne("[data-start-failed]"));
      // FR-13: the host can start the same setup again.
      expect(shownRows()).toEqual(rows);
      expect(isStartOffered()).toBe(true);
      fireEvent.click(findButton("Start game"));
      await waitFor(() => findOne('[data-player-link="Ada"]'));
      expect(messages[1]).toEqual(messages[0]);
    },
  );
});
