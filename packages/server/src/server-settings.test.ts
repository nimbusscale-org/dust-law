import { expect, it } from "vitest";
import { readServerSettings } from "./server-settings.js";

const HOUR_MILLISECONDS = 3_600_000;

// Each variable is written as NAME=value.
function environmentOf(...variables: readonly string[]) {
  return Object.fromEntries(
    variables.map((variable): [string, string] => {
      const [name = "", value = ""] = variable.split("=");
      return [name, value];
    }),
  );
}

it("keeps a game for 24 hours when no game lifetime is set", () => {
  const environment = environmentOf("PORT=8080");

  // FR-131.
  expect(readServerSettings(environment).gameLifetimeMilliseconds).toBe(
    24 * HOUR_MILLISECONDS,
  );
});

it("reads the port, the game lifetime and the fixed seed", () => {
  const { port, gameLifetimeMilliseconds, fixedSeed } = readServerSettings(
    environmentOf("PORT=8123", "GAME_LIFETIME_HOURS=0.5", "FIXED_SEED=42"),
  );

  // TR-106-1.
  expect(port).toBe(8123);
  // TD-11.
  expect(gameLifetimeMilliseconds).toBe(HOUR_MILLISECONDS / 2);
  // TR-116-1.
  expect(fixedSeed).toBe(42);
});

it("has no fixed seed when none is set", () => {
  // TR-4: the server then picks each game's seed.
  expect(
    readServerSettings(environmentOf("PORT=8080")).fixedSeed,
  ).toBeUndefined();
});

it.each([
  { name: "PORT", variables: [] },
  { name: "PORT", variables: ["PORT=web"] },
  { name: "PORT", variables: ["PORT=70000"] },
  {
    name: "GAME_LIFETIME_HOURS",
    variables: ["PORT=8080", "GAME_LIFETIME_HOURS=0"],
  },
  {
    name: "GAME_LIFETIME_HOURS",
    variables: ["PORT=8080", "GAME_LIFETIME_HOURS=597"],
  },
  {
    name: "GAME_LIFETIME_HOURS",
    variables: ["PORT=8080", "GAME_LIFETIME_HOURS=day"],
  },
  { name: "FIXED_SEED", variables: ["PORT=8080", "FIXED_SEED=1.5"] },
  { name: "FIXED_SEED", variables: ["PORT=8080", "FIXED_SEED=dust"] },
])("refuses $variables and names $name", ({ name, variables }) => {
  // CS-6.
  expect(() => readServerSettings(environmentOf(...variables))).toThrow(name);
});
