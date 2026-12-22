import { z } from "zod";
import shapeCatalogData from "./shape-catalog.json" with { type: "json" };
import type { Tile } from "./tile.js";

const edgeSchema = z.enum(["north", "east", "south", "west"]);

const edgeTypeSchema = z.enum(["bastion", "road", "wasteland", "outpost"]);

const borderPositionSchema = z.enum([
  "NW",
  "NE",
  "EN",
  "ES",
  "SE",
  "SW",
  "WS",
  "WN",
]);

const roadSegmentEndSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("junction") }),
  z.strictObject({ type: z.literal("gate"), bastionSegmentId: z.string() }),
]);

// A shape carries no hostile, so the strict object refuses a hostileSegment.
const shapeTileSchema = z.strictObject({
  edges: z.strictObject({
    north: edgeTypeSchema,
    east: edgeTypeSchema,
    south: edgeTypeSchema,
    west: edgeTypeSchema,
  }),
  bastionSegments: z.array(
    z.strictObject({ id: z.string(), edges: z.array(edgeSchema) }),
  ),
  roadSegments: z.array(
    z.strictObject({
      edges: z.array(edgeSchema),
      endsAt: roadSegmentEndSchema.exactOptional(),
    }),
  ),
  wastelandSegments: z.array(
    z.strictObject({
      borderPositions: z.array(borderPositionSchema),
      borderedBastionSegmentIds: z.array(z.string()),
    }),
  ),
  hasOutpost: z.boolean(),
});

// Each shape's tile is in the shape's reference orientation.
const shapeCatalogSchema = z.strictObject({
  // A fraction, so 15% is 0.15.
  hostileChance: z.number().min(0).max(1),
  shapes: z.array(
    z.strictObject({
      id: z.string(),
      weight: z.number().positive(),
      tile: shapeTileSchema,
    }),
  ),
});

export interface Shape {
  readonly id: string;
  readonly weight: number;
  readonly tile: Tile;
}

export interface ShapeCatalog {
  readonly hostileChance: number;
  readonly shapes: readonly Shape[];
}

// Meets CS-6.
export function parseShapeCatalog(data: unknown): ShapeCatalog {
  return shapeCatalogSchema.parse(data);
}

// Meets TD-5.
export const shapeCatalog = parseShapeCatalog(shapeCatalogData);
