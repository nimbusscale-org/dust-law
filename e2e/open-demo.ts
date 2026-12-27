import type { Page } from "@playwright/test";

// The same seed gives the same tiles each time.
export async function openDemo(page: Page, seed: number): Promise<void> {
  await page.addInitScript((fixedSeed) => {
    Math.random = () => fixedSeed / Number.MAX_SAFE_INTEGER;
  }, seed);
  // A short game keeps the tests short.
  await page.goto("demo.html?tiles=10");
}
