import { expect, test, type Page } from "@playwright/test";
import { openDemo } from "./open-demo.js";
import { layPickedTile, pickTileThatFits, zoomOut } from "./play-game.js";

const SEED = 1;
const TURNS = 30;

// Deploys on the laid tile, and leaves a garrison in each bastion and on each outpost.
async function makeOtherChoices(page: Page): Promise<void> {
  const choices = page.locator(
    "[data-deployable-segment], [data-garrison-choice]",
  );
  while ((await choices.count()) > 0) {
    await choices.first().click();
  }
}

test("a person plays a whole game by tapping, until it shows the winners", async ({
  page,
}) => {
  // With several games running at once, one took WebKit up to 17 seconds, measured on 2026-12-25. A
  // slower machine could go over Playwright's default of 30 seconds, though nothing is wrong.
  test.setTimeout(120_000);
  await openDemo(page, SEED);
  await zoomOut(page);

  for (let turn = 1; turn <= TURNS; turn += 1) {
    await pickTileThatFits(page);
    await layPickedTile(page);
    // FR-40: the start tile, and one tile for each turn.
    await expect(page.locator("[data-space]")).toHaveCount(turn + 1);
    await makeOtherChoices(page);
  }

  // FR-87, FR-91.
  await expect(page.locator("[data-winner]").first()).toBeVisible();
  await expect(page.locator("[data-hand-tile]")).toHaveCount(0);
});
