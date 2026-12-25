import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";

const PLAYER_NAMES = ["Red", "Blue"] as const;
// Zoomed out this far, the board shows a square of 13 tiles on each side.
const ZOOM_OUT_TAPS = 2;
// Everything a page can offer a player to choose.
const CHOICES = [
  "[data-hand-tile]:enabled",
  "[data-highlighted-space]",
  "[data-deployable-segment]",
  "[data-garrison-choice]",
].join();

async function startGameOnServer(page: Page): Promise<void> {
  await page.goto("demo.html");
  await page
    .getByRole("button", { name: "Start a game on the server" })
    .click();
  await expect(page.locator("a[data-player-link]")).toHaveCount(2);
}

function findLink(page: Page, playerName: string): Locator {
  return page.locator(`a[data-player-link="${playerName}"]`);
}

async function addressOf(link: Locator): Promise<string> {
  return (await link.innerText()).trim();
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

async function expectGameOf(page: Page, playerName: string): Promise<void> {
  await expect(page.locator(`[data-viewer="${playerName}"]`)).toBeVisible();
  await expect(page.locator("[data-hand-tile]")).toHaveCount(3);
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
  const winner = one.locator("[data-winner]").first();
  await expect
    .poll(
      async () =>
        (await countChoices(one)) > 0 ||
        (await countChoices(other)) > 0 ||
        (await winner.isVisible()),
    )
    .toBe(true);
  if (await winner.isVisible()) {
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

async function layTile(page: Page, other: Page): Promise<void> {
  const laidCount = await page.locator("[data-space]").count();
  await pickTileThatFits(page);
  await layPickedTile(page);
  for (const shown of [page, other]) {
    // FR-4: both players see the tile, with no reload.
    await expect(shown.locator("[data-space]")).toHaveCount(laidCount + 1);
  }
}

// Makes the choice the page offers, and waits until the page shows its result.
async function makeChoice(page: Page, other: Page): Promise<void> {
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
    await layTile(page, other);
  }
}

test("two people play a whole game from the player links the host is shown", async ({
  page: hostPage,
  context,
  browser,
}) => {
  // Each choice goes to the server and back, on two pages, so this can take longer than Playwright's
  // default of 30 seconds.
  test.setTimeout(180_000);
  await startGameOnServer(hostPage);
  const redAddress = await addressOf(findLink(hostPage, "Red"));
  const blueAddress = await addressOf(findLink(hostPage, "Blue"));
  const newTab = context.waitForEvent("page");
  await findLink(hostPage, "Red").click();
  const redPage = await newTab;
  const bluePage = await openInNewContext(browser, blueAddress);

  expect(redPage.url()).toBe(redAddress);
  // FR-112.
  await expectGameOf(redPage, "Red");
  await expectGameOf(bluePage, "Blue");

  for (const page of [redPage, bluePage]) {
    for (let taps = 0; taps < ZOOM_OUT_TAPS; taps += 1) {
      await page.getByRole("button", { name: "Zoom out" }).click();
    }
  }
  let asked = await findAskedPage([redPage, bluePage]);
  while (asked !== undefined) {
    const [page, other] = asked;
    // FR-112: a page offers choices only while the game waits for its own player.
    expect(await countChoices(other)).toBe(0);
    await makeChoice(page, other);
    asked = await findAskedPage([redPage, bluePage]);
  }

  for (const page of [redPage, bluePage]) {
    // FR-4: both players see the end of the game.
    await expect(page.locator("[data-winner]").first()).toBeVisible();
    await expect(page.locator("[data-hand-tile]")).toHaveCount(0);
  }
});

test("the host is shown each player link once, and no controls over the game", async ({
  page,
}) => {
  await startGameOnServer(page);

  const addresses: string[] = [];
  for (const name of PLAYER_NAMES) {
    const link = findLink(page, name);
    const address = await addressOf(link);
    addresses.push(address);
    // FR-109.
    expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/.*\?link=.+$/);
    await expect(link).toHaveAttribute("href", address);
  }
  // FR-109.
  expect(new Set(addresses).size).toBe(2);
  // FR-109: only the host's own link is marked as theirs.
  await expect(findLink(page, "Red").locator("..")).toContainText(/\bYou\b/);
  await expect(findLink(page, "Blue").locator("..")).not.toContainText(
    /\bYou\b/,
  );
  // FR-110: the links take the place of the demo's own game.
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
  await startGameOnServer(hostPage);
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
  await page.goto("demo.html?link=made-up");

  // FR-117.
  await expect(
    page.getByText(
      "This game is no longer available. It may have timed out, or the server may have restarted.",
    ),
  ).toBeVisible();
  await expect(page.locator("[data-space]")).toHaveCount(0);
});
