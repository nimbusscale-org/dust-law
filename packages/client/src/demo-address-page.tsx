import {
  FEWEST_TILES_PER_PLAYER,
  MOST_TILES_PER_PLAYER,
} from "@dust-law/engine/src/game-setup.js";
import type { ReactNode } from "react";
import { z } from "zod";
import { DemoPage } from "./demo-page.js";
import { MessagePage } from "./message-page.js";

const tilesPerPlayerSchema = z
  .string()
  // Number() also reads text such as "2e1", "0x14" and " 20" as a whole number.
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.int().min(FEWEST_TILES_PER_PLAYER).max(MOST_TILES_PER_PLAYER));

const WRONG_TILES_MESSAGE = `The tiles per player in the address has to be a whole number from ${String(FEWEST_TILES_PER_PLAYER)} to ${String(MOST_TILES_PER_PLAYER)}, written in digits alone.`;

export function DemoAddressPage({
  seed,
  search,
}: {
  // A whole number.
  readonly seed: number;
  // The address's query string, such as "?tiles=15", or an empty string.
  readonly search: string;
}): ReactNode {
  const tiles = new URLSearchParams(search).get("tiles");
  if (tiles === null) {
    return <DemoPage seed={seed} />;
  }
  const { success, data } = tilesPerPlayerSchema.safeParse(tiles);
  return success ? (
    <DemoPage seed={seed} tilesPerPlayer={data} />
  ) : (
    <MessagePage message={WRONG_TILES_MESSAGE} />
  );
}
