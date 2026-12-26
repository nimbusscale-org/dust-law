import { expect, test, type Page } from "@playwright/test";
import { openDemo } from "./open-demo.js";
import {
  findContrastProblems,
  findHiddenItemsInPage,
  findSmallButtons,
  openRules,
  WINDOW_SIZES,
} from "./page-checks.js";

const SEED = 1;
const RULES = "[data-rules]";

async function goToLayStep(page: Page): Promise<void> {
  await openDemo(page, SEED);
  await expect(page.locator("[data-picked-tile]")).toBeVisible();
}

// Only the start tile is on the board, so any tile in the hand can be laid as it is, and has a segment
// to deploy on.
async function goFromLayStepToDeployStep(page: Page): Promise<void> {
  await page.locator('[data-hand-tile="1"]').click();
  await page.locator("[data-highlighted-space]").first().click();
  await expect(page.getByRole("button", { name: "Skip" })).toBeVisible();
}

for (const { name, width, height } of WINDOW_SIZES) {
  test.describe(`on ${name}, ${String(width)} by ${String(height)}`, () => {
    test.use({ viewport: { width, height } });

    test.beforeEach(async ({ page }) => {
      await goToLayStep(page);
    });

    test("each button is big enough to tap", async ({ page }) => {
      // FR-111-1.
      expect(await findSmallButtons(page)).toEqual([]);

      await goFromLayStepToDeployStep(page);
      // FR-111-1.
      expect(await findSmallButtons(page)).toEqual([]);
    });

    test("no text or button is cut off or covered", async ({ page }) => {
      // FR-111-2.
      expect(await findHiddenItemsInPage(page)).toEqual([]);

      await goFromLayStepToDeployStep(page);
      // FR-111-2.
      expect(await findHiddenItemsInPage(page)).toEqual([]);
    });

    test("each text has enough contrast", async ({ page }) => {
      // FR-111-3: a text whose contrast axe can't work out is a problem too.
      expect(await findContrastProblems(page)).toEqual([]);

      await goFromLayStepToDeployStep(page);
      // FR-111-3: a text whose contrast axe can't work out is a problem too.
      expect(await findContrastProblems(page)).toEqual([]);
    });

    test("the rules are readable, and easy to tap", async ({ page }) => {
      await openRules(page);

      // FR-111-1.
      expect(await findSmallButtons(page)).toEqual([]);
      // FR-111-2.
      expect(await findHiddenItemsInPage(page, RULES)).toEqual([]);
      // FR-111-3: a text whose contrast axe can't work out is a problem too.
      expect(await findContrastProblems(page, RULES)).toEqual([]);
    });
  });
}
