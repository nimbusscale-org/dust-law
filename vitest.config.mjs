import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: [
      ...configDefaults.exclude,
      // tsc -b compiles each test file into its package's dist folder, and never deletes one whose
      // source is gone. Without this, Vitest would run each test twice, and keep running deleted
      // ones.
      "**/dist/**",
      // Meets TR-111-2.
      "e2e/**",
    ],
    // With two copies of the suite running at once on an 8-core server, tests that pass alone in
    // under 3.5 seconds took up to 6.7, measured on 2026-12-24. Vitest's default of 5 seconds
    // would fail them, though nothing is wrong with them.
    testTimeout: 15_000,
  },
});
