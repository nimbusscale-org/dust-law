import path from "node:path";
import { z } from "zod";
import type { ServerSettings } from "./server.js";

const HOUR_MILLISECONDS = 3_600_000;
// Relative to the folder the server is started in, so that folder has to hold this path.
const CLIENT_FOLDER = "packages/client/dist/demo";

// Number() reads an empty text as 0, so min(1) refuses one.
const numberTextSchema = z.string().trim().min(1).transform(Number);

type Environment = Readonly<Record<string, string | undefined>>;

function readSetting<Setting>(
  environment: Environment,
  name: string,
  schema: z.ZodType<Setting>,
): Setting {
  const parsed = schema.safeParse(environment[name]);
  if (!parsed.success) {
    throw new Error(`${name} isn't valid. ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function readServerSettings(environment: Environment): ServerSettings {
  const port = readSetting(
    environment,
    "PORT",
    numberTextSchema.pipe(z.int().min(0).max(65_535)),
  );
  // Meets TD-11. A longer time doesn't fit in one setTimeout, which would then fire at once.
  const gameLifetimeHours = readSetting(
    environment,
    "GAME_LIFETIME_HOURS",
    numberTextSchema.pipe(z.number().positive().max(596)).default(24),
  );
  const fixedSeed = readSetting(
    environment,
    "FIXED_SEED",
    numberTextSchema.pipe(z.int()).optional(),
  );
  return {
    port,
    gameLifetimeMilliseconds: gameLifetimeHours * HOUR_MILLISECONDS,
    clientFolder: path.resolve(CLIENT_FOLDER),
    ...(fixedSeed === undefined ? {} : { fixedSeed }),
  };
}
