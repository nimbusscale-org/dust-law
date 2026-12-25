import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";

const PLAYER_NAMES = ["Ada", "Bo"] as const;
// Zoomed out this far, the board shows a square of 13 tiles on each side.
const ZOOM_OUT_TAPS = 2;
// Everything a page can offer a player to choose.
const CHOICES = [
  "[data-hand-tile]:enabled",
  "[data-highlighted-space]",
  "[data-deployable-segment]",
  "[data-garrison-choice]",
].join();
const CATEGORY_COUNT = 6;

function findRow(page: Page, place: number): Locator {
  return page.locator(`[data-setup-player="${String(place)}"]`);
}

async function setUpGame(page: Page): Promise<void> {
  await page.goto("/");
  await findRow(page, 0).locator("[data-display-name]").fill("Ada");
  await findRow(page, 0).locator('[data-color-choice="teal"]').click();
  await page.getByRole("button", { name: "Add player" }).click();
  await findRow(page, 1).locator("[data-display-name]").fill("Bo");
  await page.locator("[data-tiles-per-player]").fill("10");
  await page.getByRole("button", { name: "Start game" }).click();
  await expect(page.locator("a[data-player-link]")).toHaveCount(2);
}

async function linkAddress(page: Page, playerName: string): Promise<string> {
  const link = page.locator(`a[data-player-link="${playerName}"]`);
  return (await link.getAttribute("href")) ?? "";
}

// In a browser context of its own, as on the player's own iPad.
async function openInNewContext(
  browser: Browser,
  address: string,
): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(address);
  return page;
}

function countChoices(page: Page): Promise<number> {
  return page.locator(CHOICES).count();
}

// Gives the page of the player the game waits for, then the other one. Gives undefined once the
// game has ended.
async function findAskedPage(
  pages: readonly [Page, Page],
): Promise<readonly [Page, Page] | undefined> {
  const [one, other] = pages;
  const endScreen = one.locator("[data-end-screen]");
  await expect
    .poll(
      async () =>
        (await countChoices(one)) > 0 ||
        (await countChoices(other)) > 0 ||
        (await endScreen.count()) > 0,
    )
    .toBe(true);
  if ((await endScreen.count()) > 0) {
    return undefined;
  }
  return (await countChoices(one)) > 0 ? [one, other] : [other, one];
}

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
  const keys = await page
    .locator("[data-highlighted-space]")
    .evaluateAll((elements) =>
      elements.map(
        (element) => element.getAttribute("data-highlighted-space") ?? "",
      ),
    );
  const distance = (key: string): number =>
    Math.hypot(...key.split(",").map(Number));
  const [nearest = ""] = keys.toSorted((a, b) => distance(a) - distance(b));
  await page.locator(`[data-highlighted-space="${nearest}"]`).click();
}

// Makes the choice the page offers, and waits until the page shows its result.
async function makeChoice(page: Page): Promise<void> {
  const deployable = page.locator("[data-deployable-segment]");
  const garrison = page.locator("[data-garrison-choice]");
  const stuck = page.locator("[data-stuck-hand]");
  if ((await deployable.count()) > 0) {
    await deployable.first().click();
    await expect(deployable).toHaveCount(0);
  } else if ((await garrison.count()) > 0) {
    const decisions = page.locator("[data-garrison-decision]");
    const decisionCount = await decisions.count();
    await garrison.first().click();
    await expect(decisions).toHaveCount(decisionCount + 1);
  } else if ((await stuck.count()) > 0) {
    await page.locator("[data-hand-tile]").first().click();
    await expect(page.locator("[data-hand-tile]:enabled")).toHaveCount(0);
  } else {
    const laidCount = await page.locator("[data-space]").count();
    await pickTileThatFits(page);
    await layPickedTile(page);
    await expect(page.locator("[data-space]")).toHaveCount(laidCount + 1);
  }
}

async function zoomOut(page: Page): Promise<void> {
  for (let taps = 0; taps < ZOOM_OUT_TAPS; taps += 1) {
    await page.getByRole("button", { name: "Zoom out" }).click();
  }
}

async function expectEndScreen(page: Page, laidCount: number): Promise<void> {
  const endScreen = page.locator("[data-end-screen]");
  // FR-103, FR-118.
  await expect(endScreen.locator("[data-winner]").first()).toBeVisible();
  for (const name of PLAYER_NAMES) {
    const cells = endScreen.locator(
      `[data-final-player="${name}"] [data-category-points]`,
    );
    // FR-103.
    await expect(cells).toHaveCount(CATEGORY_COUNT);
    const points = (await cells.allInnerTexts()).map(Number);
    // FR-103: a row's cells add up to the player's points total.
    await expect(
      page.locator(`[data-player="${name}"] [data-points-total]`),
    ).toHaveText(String(points.reduce((sum, cell) => sum + cell, 0)));
  }
  // FR-119.
  await expect(page.locator("[data-space]")).toHaveCount(laidCount);
  await expect(page.locator("[data-space]").first()).toBeVisible();
}

test("two people set up a game, play it to the end screen, and open it again", async ({
  page: hostPage,
  browser,
}) => {
  // Each choice goes to the server and back, on two pages, so this can take longer than Playwright's
  // default of 30 seconds.
  test.setTimeout(180_000);
  await setUpGame(hostPage);
  const adaAddress = await linkAddress(hostPage, "Ada");
  const boAddress = await linkAddress(hostPage, "Bo");
  // FR-109, FR-111: each link is the game's own page.
  expect(adaAddress).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/\?link=.+$/);
  const adaPage = await openInNewContext(browser, adaAddress);
  const boPage = await openInNewContext(browser, boAddress);
  await expect(adaPage.locator('[data-viewer="Ada"]')).toBeVisible();
  await expect(boPage.locator('[data-viewer="Bo"]')).toBeVisible();
  await zoomOut(adaPage);
  await zoomOut(boPage);

  let asked = await findAskedPage([adaPage, boPage]);
  while (asked !== undefined) {
    const [page] = asked;
    await makeChoice(page);
    asked = await findAskedPage([adaPage, boPage]);
  }

  const laidCount = await adaPage.locator("[data-space]").count();
  await expectEndScreen(adaPage, laidCount);
  await expectEndScreen(boPage, laidCount);
  // FR-119: the final board still zooms.
  await adaPage.getByRole("button", { name: "Zoom in" }).click();

  await expectEndScreen(await openInNewContext(browser, boAddress), laidCount);
});
