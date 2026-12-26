import { expect, test, type Page } from "@playwright/test";
import {
  findContrastProblems,
  findHiddenItemsInPage,
  findSmallButtons,
  openRules,
  WINDOW_SIZES,
} from "./page-checks.js";
import {
  fillInSetup,
  findAskedPage,
  makeChoice,
  openNewGame,
  startGame,
} from "./play-game.js";

// 20 of the widest letters, less one to tell the players apart.
const LONG_NAMES = ["A", "B", "C", "D", "E"].map(
  (letter) => `${"W".repeat(19)}${letter}`,
);

const RULES = "[data-rules]";

async function expectReadable(
  page: Page,
  rootSelector = "body",
): Promise<void> {
  for (const { name, width, height } of WINDOW_SIZES) {
    await test.step(`on ${name}, ${String(width)} by ${String(height)}`, async () => {
      await page.setViewportSize({ width, height });
      // FR-111-1.
      expect.soft(await findSmallButtons(page)).toEqual([]);
      // FR-111-2.
      expect.soft(await findHiddenItemsInPage(page, rootSelector)).toEqual([]);
      // FR-111-3: a text whose contrast axe can't work out is a problem too.
      expect.soft(await findContrastProblems(page, rootSelector)).toEqual([]);
    });
  }
}

async function openScoringLog(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Scoring log" }).click();
  await expect(page.locator("[data-scoring-turn]").first()).toBeVisible();
}

test("the setup screen is readable, and easy to tap", async ({ page }) => {
  await fillInSetup(page, LONG_NAMES);
  // FR-111-1, FR-111-2, FR-111-3.
  await expectReadable(page);

  await page.locator("[data-tiles-per-player]").fill("9");
  await expect(page.locator("[data-setup-problem]")).toBeVisible();
  // FR-111-1, FR-111-2, FR-111-3.
  await expectReadable(page);
});

test("the rules on the setup screen are readable, and easy to tap", async ({
  page,
}) => {
  await page.goto("/");
  await openRules(page);

  // FR-111-1, FR-111-2, FR-111-3.
  await expectReadable(page, RULES);
});

test("the player links are readable, and easy to tap", async ({ page }) => {
  await startGame(page, LONG_NAMES);

  // FR-111-1, FR-111-2, FR-111-3.
  await expectReadable(page);
});

test("the game screen with the scoring log open is readable, and easy to tap", async ({
  page: hostPage,
  browser,
}) => {
  // Five pages play until something is scored, so this can take longer than Playwright's default of
  // 30 seconds.
  test.setTimeout(120_000);
  const pages = await openNewGame(hostPage, browser, LONG_NAMES);
  let asked = await findAskedPage(pages);
  while (
    asked !== undefined &&
    (await asked.locator("[data-scored-feature]").count()) === 0
  ) {
    await makeChoice(asked);
    asked = await findAskedPage(pages);
  }
  const waiting = pages.find((page) => page !== asked);
  if (asked === undefined || waiting === undefined) {
    throw new Error("The game ended before anything was scored.");
  }

  // One page offers choices, and the other one doesn't.
  for (const page of [asked, waiting]) {
    await openScoringLog(page);
    // FR-111-1, FR-111-2, FR-111-3.
    await expectReadable(page);
  }
});

test("the end screen is readable, and easy to tap", async ({
  page: hostPage,
  browser,
}) => {
  // Two pages play a whole game, so this can take longer than Playwright's default of 30 seconds.
  test.setTimeout(180_000);
  const pages = await openNewGame(hostPage, browser, LONG_NAMES.slice(0, 2));
  let asked = await findAskedPage(pages);
  while (asked !== undefined) {
    await makeChoice(asked);
    asked = await findAskedPage(pages);
  }

  const [endedPage] = pages;
  if (endedPage === undefined) {
    throw new Error("The game has no players.");
  }
  await expect(endedPage.locator("[data-end-screen]")).toBeVisible();
  await openScoringLog(endedPage);
  // FR-111-1, FR-111-2, FR-111-3.
  await expectReadable(endedPage);
});

test("the page with a message is readable", async ({ page }) => {
  await page.goto("/?link=made-up");
  await expect(page.getByText("no longer available")).toBeVisible();

  // FR-111-2, FR-111-3.
  await expectReadable(page);
});
