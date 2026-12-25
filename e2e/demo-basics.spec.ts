import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { openDemo } from "./open-demo.js";

const SEED = 1;
const MOST_DRAWS = 50;
const SMALLEST_BUTTON_PIXELS = 44;

const WINDOW_SIZES = [
  { name: "an iPad on its side", width: 1024, height: 768 },
  { name: "an upright iPad", width: 768, height: 1024 },
  { name: "an iPad with another app beside it", width: 507, height: 1024 },
  { name: "a desktop", width: 1440, height: 900 },
];

async function goToLayStep(page: Page): Promise<void> {
  await openDemo(page, SEED);
  await expect(page.locator("[data-picked-tile]")).toBeVisible();
}

// A tile with no segment has no deploy step, and one that fits nowhere as it's turned can't be laid,
// so this draws until the picked tile has a segment and a space.
async function goFromLayStepToDeployStep(page: Page): Promise<void> {
  const segments = page.locator("[data-picked-tile] [data-segment]");
  const spaces = page.locator("[data-highlighted-space]");
  for (
    let draws = 0;
    draws < MOST_DRAWS &&
    ((await segments.count()) === 0 || (await spaces.count()) === 0);
    draws += 1
  ) {
    await page.getByRole("button", { name: "Draw another tile" }).click();
  }
  await spaces.first().click();
  await expect(page.getByRole("button", { name: "Skip" })).toBeVisible();
}

function findSmallButtons(page: Page): Promise<string[]> {
  return page.getByRole("button").evaluateAll(
    (buttons, smallest) =>
      buttons.flatMap((button) => {
        const { width, height } = button.getBoundingClientRect();
        // Layout can leave a size a tiny fraction of a pixel short.
        return Math.min(width, height) < smallest - 0.01
          ? [`${button.textContent}: ${String(width)} by ${String(height)}`]
          : [];
      }),
    SMALLEST_BUTTON_PIXELS,
  );
}

// Each function from here to findHiddenItems runs in the page. PAGE_FUNCTIONS lists them, and they
// use nothing else from this file.
function isInside(inner: DOMRect, outer: DOMRect): boolean {
  // Rects of text and of its box can differ by the rounding of a pixel.
  const tolerance = 1;
  return (
    inner.left >= outer.left - tolerance &&
    inner.top >= outer.top - tolerance &&
    inner.right <= outer.right + tolerance &&
    inner.bottom <= outer.bottom + tolerance
  );
}

function boxOf(element: Element): Element {
  const parent = element.parentElement;
  return getComputedStyle(element).display === "inline" && parent !== null
    ? boxOf(parent)
    : element;
}

// scrollIntoView also moves what a user can't scroll, so that's put back.
function scrollAsUser(element: Element): void {
  element.scrollIntoView({ block: "center", inline: "center" });
  for (
    let ancestor = element.parentElement;
    ancestor !== null;
    ancestor = ancestor.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(ancestor);
    if (["hidden", "clip"].includes(overflowX)) {
      ancestor.scrollLeft = 0;
    }
    if (["hidden", "clip"].includes(overflowY)) {
      ancestor.scrollTop = 0;
    }
  }
}

// The middle, and a point just inside each edge. A corner can be rounded off.
function pointsOf({ left, top, right, bottom }: DOMRect): [number, number][] {
  const middleX = (left + right) / 2;
  const middleY = (top + bottom) / 2;
  return [
    [middleX, middleY],
    [left + 2, middleY],
    [right - 2, middleY],
    [middleX, top + 2],
    [middleX, bottom - 2],
  ];
}

function findProblems(
  rects: DOMRect[],
  isFound: (hit: Element | null) => boolean,
): string[] {
  const page = new DOMRect(0, 0, innerWidth, innerHeight);
  return [
    ...(rects.every((rect) => isInside(rect, page))
      ? []
      : ["isn't fully inside the window"]),
    ...(rects
      .flatMap(pointsOf)
      .every(([x, y]) => isFound(document.elementFromPoint(x, y)))
      ? []
      : ["is cut off or covered"]),
  ];
}

function checkButton(button: Element): string[] {
  scrollAsUser(button);
  return findProblems([button.getBoundingClientRect()], (hit) =>
    button.contains(hit),
  ).map((problem) => `Button "${button.textContent}" ${problem}`);
}

function checkText(text: Node, parent: Element): string[] {
  scrollAsUser(parent);
  const range = document.createRange();
  range.selectNodeContents(text);
  const rects = [...range.getClientRects()].filter(({ width }) => width > 0);
  const box = boxOf(parent).getBoundingClientRect();
  return [
    ...findProblems(rects, (hit) => hit === parent),
    ...(rects.every((rect) => isInside(rect, box))
      ? []
      : ["doesn't fit inside its box"]),
  ].map((problem) => `Text "${text.textContent ?? ""}" ${problem}`);
}

function checkEachText(): string[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const problems: string[] = [];
  while (walker.nextNode() !== null) {
    const text = walker.currentNode;
    if (text.parentElement !== null && text.textContent?.trim() !== "") {
      problems.push(...checkText(text, text.parentElement));
    }
  }
  return problems;
}

function findHiddenItems(): string[] {
  // elementFromPoint passes over an element that takes no taps, though it can cover text.
  const style = document.createElement("style");
  style.textContent = "* { pointer-events: auto !important; }";
  document.head.append(style);
  const problems = [
    ...[...document.querySelectorAll("button")].flatMap(checkButton),
    ...checkEachText(),
  ];
  style.remove();
  return problems;
}

const PAGE_FUNCTIONS = [
  isInside,
  boxOf,
  scrollAsUser,
  pointsOf,
  findProblems,
  checkButton,
  checkText,
  checkEachText,
  findHiddenItems,
];

function findHiddenItemsInPage(page: Page): Promise<string[]> {
  return page.evaluate<string[]>(
    `(() => { ${PAGE_FUNCTIONS.map(String).join("\n")} return findHiddenItems(); })()`,
  );
}

async function findContrastProblems(page: Page): Promise<string[]> {
  // axe takes checks, though its type for the options leaves it out.
  const options = {
    runOnly: ["color-contrast"],
    // Otherwise axe leaves out a text that's only a symbol, such as a zoom button's.
    checks: { "color-contrast": { options: { ignoreUnicode: false } } },
  };
  const { violations, incomplete } = await new AxeBuilder({ page })
    .options(options)
    .analyze();
  return [...violations, ...incomplete].flatMap(({ nodes }) =>
    nodes.map(({ html, failureSummary = "" }) => `${html}: ${failureSummary}`),
  );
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
  });
}
