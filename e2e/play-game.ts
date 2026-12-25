import {
  expect,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";

// Zoomed out this far, the board shows a square of 13 tiles on each side.
const ZOOM_OUT_TAPS = 2;
// Everything a page can offer a player to choose.
export const CHOICES = [
  "[data-hand-tile]:enabled",
  "[data-highlighted-space]",
  "[data-deployable-segment]",
  "[data-garrison-choice]",
].join();

export async function fillInSetup(
  page: Page,
  playerNames: readonly string[],
): Promise<void> {
  await page.goto("/");
  for (const [place, name] of playerNames.entries()) {
    if (place > 0) {
      await page.getByRole("button", { name: "Add player" }).click();
    }
    await page
      .locator(`[data-setup-player="${String(place)}"] [data-display-name]`)
      .fill(name);
  }
  await page.locator("[data-tiles-per-player]").fill("10");
}

export async function startGame(
  page: Page,
  playerNames: readonly string[],
): Promise<void> {
  await fillInSetup(page, playerNames);
  await page.getByRole("button", { name: "Start game" }).click();
  await expect(page.locator("a[data-player-link]")).toHaveCount(
    playerNames.length,
  );
}

export function findLink(page: Page, playerName: string): Locator {
  return page.locator(`a[data-player-link="${playerName}"]`);
}

export async function addressOf(link: Locator): Promise<string> {
  return (await link.innerText()).trim();
}

// In a browser context of its own, as on the player's own iPad.
export async function openInNewContext(
  browser: Browser,
  address: string,
): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(address);
  return page;
}

// Starts a game from the setup screen, and opens every player's link.
export async function openNewGame(
  hostPage: Page,
  browser: Browser,
  playerNames: readonly string[],
): Promise<readonly Page[]> {
  await startGame(hostPage, playerNames);
  const pages: Page[] = [];
  for (const name of playerNames) {
    const page = await openInNewContext(
      browser,
      await addressOf(findLink(hostPage, name)),
    );
    await expect(page.locator(`[data-viewer="${name}"]`)).toBeVisible();
    await zoomOut(page);
    pages.push(page);
  }
  return pages;
}

export async function zoomOut(page: Page): Promise<void> {
  for (let taps = 0; taps < ZOOM_OUT_TAPS; taps += 1) {
    await page.getByRole("button", { name: "Zoom out" }).click();
  }
}

export function countChoices(page: Page): Promise<number> {
  return page.locator(CHOICES).count();
}

// Gives the page of the player the game waits for. Gives undefined once the game has ended.
export async function findAskedPage(
  pages: readonly Page[],
): Promise<Page | undefined> {
  let asked: Page | undefined;
  await expect
    .poll(async () => {
      for (const page of pages) {
        if ((await countChoices(page)) > 0) {
          asked = page;
          return true;
        }
      }
      const endScreens = await Promise.all(
        pages.map((page) => page.locator("[data-end-screen]").count()),
      );
      return endScreens.every((count) => count > 0);
    })
    .toBe(true);
  return asked;
}

export async function pickTileThatFits(page: Page): Promise<void> {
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
export async function layPickedTile(page: Page): Promise<void> {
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
export async function makeChoice(page: Page): Promise<void> {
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
