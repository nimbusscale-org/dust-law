import { expect, test, type Locator } from "@playwright/test";
import { openDemo } from "./open-demo.js";
import { openRules, WINDOW_SIZES } from "./page-checks.js";

const SEED = 1;
const PICTURES = [
  {
    name: "gang stronghold",
    selector: '[data-rules-hostile="bastion"]',
  },
  {
    name: "raider camp",
    selector: '[data-rules-hostile="road"]',
  },
  {
    name: "mutant warren",
    selector: '[data-rules-hostile="wasteland"]',
  },
  {
    name: "dead zone",
    selector: "[data-rules-dead-zone]",
  },
];

// Leaves out the width of a shape's line, since the board cuts that off at a dead zone's edges.
function findCutOffShapes(picture: Locator): Promise<string[]> {
  return picture.evaluate((svg) => {
    const box = svg.getBoundingClientRect();
    // The rounding of a pixel.
    const tolerance = 1;
    return [
      ...svg.querySelectorAll<SVGGraphicsElement>("path, circle, rect"),
    ].flatMap((shape) => {
      const { x, y, width, height } = shape.getBBox();
      const toScreen = shape.getScreenCTM();
      const corners = [
        new DOMPoint(x, y),
        new DOMPoint(x + width, y),
        new DOMPoint(x, y + height),
        new DOMPoint(x + width, y + height),
      ].map((corner) => corner.matrixTransform(toScreen ?? undefined));
      return corners.every(
        (corner) =>
          corner.x >= box.left - tolerance &&
          corner.x <= box.right + tolerance &&
          corner.y >= box.top - tolerance &&
          corner.y <= box.bottom + tolerance,
      )
        ? []
        : [shape.outerHTML];
    });
  });
}

for (const { name: windowName, width, height } of WINDOW_SIZES) {
  test(`the rules' pictures are shown whole on ${windowName}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openDemo(page, SEED);
    await openRules(page);

    for (const { name, selector } of PICTURES) {
      const picture = page
        .locator(`[data-rules] ${selector}`)
        .locator("svg")
        .first();
      await expect(picture, name).toBeVisible();
      await picture.scrollIntoViewIfNeeded();
      // FR-133-1, FR-133-2: no part of the picture is cut off.
      await expect(picture, name).toBeInViewport({ ratio: 0.99 });
      expect(await findCutOffShapes(picture), name).toEqual([]);
    }
  });
}
