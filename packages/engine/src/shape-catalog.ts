import { z } from "zod";

import shapeCatalogData from "./shape-catalog.json" with { type: "json" };
import { edgeTypesSchema, segmentSchema } from "./tile.js";

const shapeSchema = z.strictObject({
  id: z.string(),
  weight: z.number(),
  // The edge types and segments are in the shape's reference orientation.
  edgeTypes: edgeTypesSchema,
  segments: z.array(segmentSchema),
});
export type Shape = z.infer<typeof shapeSchema>;

const shapeCatalogSchema = z.strictObject({
  hostileChancePercent: z.number().min(0).max(100),
  shapes: z.array(shapeSchema),
});
export type ShapeCatalog = z.infer<typeof shapeCatalogSchema>;

export function parseShapeCatalog(data: unknown): ShapeCatalog {
  const result = shapeCatalogSchema.safeParse(data);
  if (!result.success) {
    throw new Error(
      `The shape catalog doesn't match its schema:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

// Meets TD-5.
export const shapeCatalog = parseShapeCatalog(shapeCatalogData);
