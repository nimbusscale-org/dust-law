import { expect, test, type Page } from "@playwright/test";
import { openDemo } from "./open-demo.js";

const SEED = 1;
const TURNS = 30;
// Zoomed out this far, the board shows a square of 13 tiles on each side.
const ZOOM_OUT_TAPS = 2;

async function pickTileThatFits(page: Page): Promise<void> {
  const spaces = page.locator("[data-highlighted-space]");
  const handTiles = page.locator("[data-hand-tile]");
  const handCount = await handTiles.count();
  for (let index = 0; index < handCount; index += 1) {
    await handTiles.nth(index).click();
    for (let turned = 0; turned < 360; turned += 90) {
      if ((await spaces.count()) > 0) {
        return;
      }
      await page.getByRole("button", { name: "Rotate" }).click();
    }
  }
  throw new Error("No tile in the hand can be laid.");
}

// The space nearest to the start tile, so the board stays small enough to see all of it.
async function layPickedTile(page: Page): Promise<void> {
  const spaces = page.locator("[data-highlighted-space]");
  const keys = await spaces.evaluateAll((elements) =>
    elements.map(
      (element) => element.getAttribute("data-highlighted-space") ?? "",
    ),
  );
  const distance = (key: string): number =>
    Math.hypot(...key.split(",").map(Number));
  const [nearest = ""] = keys.toSorted((a, b) => distance(a) - distance(b));
  await page.locator(`[data-highlighted-space="${nearest}"]`).click();
}

// Deploys on the laid tile, and leaves a garrison in each bastion.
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
  for (let taps = 0; taps < ZOOM_OUT_TAPS; taps += 1) {
    await page.getByRole("button", { name: "Zoom out" }).click();
  }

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
