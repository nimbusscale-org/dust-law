import { expect, test, type Page } from "@playwright/test";
import {
  findContrastProblems,
  findHiddenItemsInPage,
  findSmallButtons,
  WINDOW_SIZES,
} from "./page-checks.js";

async function showPlayerLinks(page: Page): Promise<void> {
  await page.goto("demo.html");
  await page
    .getByRole("button", { name: "Start a game on the server" })
    .click();
  await expect(page.locator("[data-player-link]")).toHaveCount(2);
}

async function openPlayerLink(page: Page, playerName: string): Promise<void> {
  await showPlayerLinks(page);
  const link = page.locator(`[data-player-link="${playerName}"]`);
  await page.goto((await link.getAttribute("href")) ?? "");
  await expect(page.locator("[data-viewer]")).toBeVisible();
}

const SCREENS = [
  { screen: "the page with the player links", open: showPlayerLinks },
  // The game waits for one of the two players, so these show a page that offers choices and one that
  // doesn't.
  {
    screen: "the page Red's link opens",
    open: (page: Page) => openPlayerLink(page, "Red"),
  },
  {
    screen: "the page Blue's link opens",
    open: (page: Page) => openPlayerLink(page, "Blue"),
  },
  {
    screen: "the page with a message",
    open: async (page: Page) => {
      await page.goto("demo.html?link=made-up");
      await expect(page.getByText("no longer available")).toBeVisible();
    },
  },
];

for (const { name, width, height } of WINDOW_SIZES) {
  test.describe(`on ${name}, ${String(width)} by ${String(height)}`, () => {
    test.use({ viewport: { width, height } });

    for (const { screen, open } of SCREENS) {
      test(`${screen} is readable, and easy to tap`, async ({ page }) => {
        await open(page);

        // FR-111-1.
        expect(await findSmallButtons(page)).toEqual([]);
        // FR-111-2.
        expect(await findHiddenItemsInPage(page)).toEqual([]);
        // FR-111-3: a text whose contrast axe can't work out is a problem too.
        expect(await findContrastProblems(page)).toEqual([]);
      });
    }
  });
}
