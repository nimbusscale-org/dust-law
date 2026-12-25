import { expect, test, type Page } from "@playwright/test";
import {
  addressOf,
  CHOICES,
  countChoices,
  findAskedPage,
  findLink,
  makeChoice,
  openInNewContext,
  startGame,
  zoomOut,
} from "./play-game.js";

const PLAYER_NAMES = ["Red", "Blue"] as const;
// Enough for each player to lay a tile.
const LAID_TILES = 3;

async function expectGameOf(page: Page, playerName: string): Promise<void> {
  await expect(page.locator(`[data-viewer="${playerName}"]`)).toBeVisible();
  await expect(page.locator("[data-hand-tile]")).toHaveCount(3);
}

test("both players see each tile that's laid, and only the asked one has choices", async ({
  page: hostPage,
  context,
  browser,
}) => {
  await startGame(hostPage, PLAYER_NAMES);
  const redAddress = await addressOf(findLink(hostPage, "Red"));
  const blueAddress = await addressOf(findLink(hostPage, "Blue"));
  const newTab = context.waitForEvent("page");
  await findLink(hostPage, "Red").click();
  const redPage = await newTab;
  const bluePage = await openInNewContext(browser, blueAddress);

  // FR-109: the link opens the address it shows.
  expect(redPage.url()).toBe(redAddress);
  // FR-112.
  await expectGameOf(redPage, "Red");
  await expectGameOf(bluePage, "Blue");

  await zoomOut(redPage);
  await zoomOut(bluePage);
  const pages = [redPage, bluePage];
  let laidCount = 1;
  while (laidCount < 1 + LAID_TILES) {
    const asked = await findAskedPage(pages);
    if (asked === undefined) {
      throw new Error("The game ended too soon.");
    }
    const other = asked === redPage ? bluePage : redPage;
    // FR-112: a page offers choices only while the game waits for its own player.
    expect(await countChoices(other)).toBe(0);
    await makeChoice(asked);
    laidCount = await asked.locator("[data-space]").count();
    // FR-4: the other player sees the tile, with no reload.
    await expect(other.locator("[data-space]")).toHaveCount(laidCount);
  }
});

test("the host is shown each player link once, and no controls over the game", async ({
  page,
}) => {
  await startGame(page, PLAYER_NAMES);

  const addresses: string[] = [];
  for (const name of PLAYER_NAMES) {
    const link = findLink(page, name);
    const address = await addressOf(link);
    addresses.push(address);
    // FR-109.
    expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/\?link=.+$/);
    await expect(link).toHaveAttribute("href", address);
  }
  // FR-109.
  expect(new Set(addresses).size).toBe(2);
  // FR-109: only the host's own link is marked as theirs.
  await expect(findLink(page, "Red").locator("..")).toContainText(/\bYou\b/);
  await expect(findLink(page, "Blue").locator("..")).not.toContainText(
    /\bYou\b/,
  );
  // FR-110: the links page has no game on it.
  await expect(page.locator("[data-space]")).toHaveCount(0);
  await expect(page.locator(CHOICES)).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("button").first()).toBeVisible();
  // FR-109: only that once.
  await expect(page.locator("[data-player-link]")).toHaveCount(0);
});

test("a page says so when its game is opened somewhere else", async ({
  page: hostPage,
  browser,
}) => {
  await startGame(hostPage, PLAYER_NAMES);
  const address = await addressOf(findLink(hostPage, "Red"));
  const older = await openInNewContext(browser, address);
  await expectGameOf(older, "Red");

  const newer = await openInNewContext(browser, address);
  await expectGameOf(newer, "Red");
  // FR-113.
  await expect(
    older.getByText("This game was opened somewhere else."),
  ).toBeVisible();
  await expect(older.locator("[data-space]")).toHaveCount(0);
  await expect(newer.locator("[data-space]")).toHaveCount(1);
});

test("a page says so when its link's game isn't on the server", async ({
  page,
}) => {
  await page.goto("/?link=made-up");

  // FR-117.
  await expect(
    page.getByText(
      "This game is no longer available. It may have timed out, or the server may have restarted.",
    ),
  ).toBeVisible();
  await expect(page.locator("[data-space]")).toHaveCount(0);
});
