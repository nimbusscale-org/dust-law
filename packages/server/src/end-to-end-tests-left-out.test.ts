import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

it("Vitest, which make check and make test run, leaves out the end-to-end tests", () => {
  // Vitest runs a test file from the folder its config is in, the repo's root.
  const testFiles = execFileSync(
    "node_modules/.bin/vitest",
    ["list", "--filesOnly"],
    { encoding: "utf8" },
  ).split("\n");

  // TR-111-2: Vitest still finds the other tests, such as this one.
  expect(testFiles).toContain(
    "packages/server/src/end-to-end-tests-left-out.test.ts",
  );
  // TR-111-2.
  expect(testFiles.filter((path) => path.startsWith("e2e/"))).toEqual([]);
});
