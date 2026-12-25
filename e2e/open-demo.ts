import type { Page } from "@playwright/test";

// The same seed gives the same tiles each time.
export async function openDemo(page: Page, seed: number): Promise<void> {
  await page.addInitScript((fixedSeed) => {
    // Math.floor(Math.random() * Number.MAX_SAFE_INTEGER) then gives the seed itself. Without the
    // half, rounding could make it one less.
    Math.random = () => (fixedSeed + 0.5) / Number.MAX_SAFE_INTEGER;
  }, seed);
  await page.goto("demo.html");
}
