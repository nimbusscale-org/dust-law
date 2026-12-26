import { expect, test } from "@playwright/test";
import { openDemo } from "./open-demo.js";
import { WINDOW_SIZES } from "./page-checks.js";

const SEED = 1;
// Farther than the rules can be long.
const WHEEL_PIXELS = 100_000;

for (const { name, width, height } of WINDOW_SIZES) {
  test(`the rules scroll in a pop-up, with their Close button in view, on ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openDemo(page, SEED);
    await page.getByRole("button", { name: "Rules", exact: true }).click();
    const rules = page.locator("[data-rules]");
    const close = page.getByRole("button", { name: "Close", exact: true });
    // FR-122-2: the pop-up fits in the window, and the game screen is still under it.
    await expect(rules).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator("[data-board]")).toBeAttached();
    await expect(close).toBeInViewport({ ratio: 0.99 });

    await page.mouse.move(width / 2, height / 2);
    await page.mouse.wheel(0, WHEEL_PIXELS);
    // FR-122-2: a player can scroll to the last of the rules.
    await expect(
      rules.locator("[data-rules-part]").last().locator("> *").last(),
    ).toBeInViewport({ ratio: 0.99 });
    await expect(close).toBeInViewport({ ratio: 0.99 });

    // The click fails while something covers the button.
    await close.click();
    // FR-122-3.
    await expect(rules).toHaveCount(0);
  });
}

test("the Escape key closes the rules, and the game screen is as the player left it", async ({
  page,
}) => {
  await openDemo(page, SEED);
  await page.locator('[data-hand-tile="1"]').click();
  await page.getByRole("button", { name: "Rotate" }).click();
  await page.getByRole("button", { name: "Zoom out" }).click();
  const board = page.locator("[data-board]");
  const pickedTile = page.locator("[data-picked-tile]");
  const viewBox = (await board.getAttribute("viewBox")) ?? "";
  const picked = await pickedTile.innerHTML();

  await page.getByRole("button", { name: "Rules", exact: true }).click();
  await expect(page.locator("[data-rules]")).toBeVisible();
  await page.keyboard.press("Escape");
  // FR-122-3.
  await expect(page.locator("[data-rules]")).toHaveCount(0);
  await expect(board).toHaveAttribute("viewBox", viewBox);
  expect(await pickedTile.innerHTML()).toBe(picked);
  await expect(page.locator('[data-hand-tile="1"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
