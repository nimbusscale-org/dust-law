import { z } from "zod";

export const edgeSchema = z.enum(["north", "east", "south", "west"]);
export type Edge = z.infer<typeof edgeSchema>;

export const edgeTypeSchema = z.enum([
  "bastion",
  "road",
  "wasteland",
  "outpost",
]);
export type EdgeType = z.infer<typeof edgeTypeSchema>;

export const borderPositionSchema = z.enum([
  "NW",
  "NE",
  "EN",
  "ES",
  "SE",
  "SW",
  "WS",
  "WN",
]);
export type BorderPosition = z.infer<typeof borderPositionSchema>;

export const edgeTypesSchema = z.strictObject({
  north: edgeTypeSchema,
  east: edgeTypeSchema,
  south: edgeTypeSchema,
  west: edgeTypeSchema,
});
export type EdgeTypes = z.infer<typeof edgeTypesSchema>;

export const bastionSegmentSchema = z.strictObject({
  kind: z.literal("bastion"),
  // Road segments and wasteland segments on the same tile refer to the bastion segment by this id.
  id: z.string(),
  edges: z.array(edgeSchema),
});
export type BastionSegment = z.infer<typeof bastionSegmentSchema>;

export const roadEndSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("junction") }),
  z.strictObject({ kind: z.literal("gate"), bastionSegmentId: z.string() }),
]);
export type RoadEnd = z.infer<typeof roadEndSchema>;

export const roadSegmentSchema = z.strictObject({
  kind: z.literal("road"),
  // A road segment with two edges runs through the tile between them. Only one with one edge
  // has endsAt (FR-25).
  edges: z.array(edgeSchema),
  endsAt: roadEndSchema.optional(),
});
export type RoadSegment = z.infer<typeof roadSegmentSchema>;

export const wastelandSegmentSchema = z.strictObject({
  kind: z.literal("wasteland"),
  borderPositions: z.array(borderPositionSchema),
  borderedBastionSegmentIds: z.array(z.string()),
});
export type WastelandSegment = z.infer<typeof wastelandSegmentSchema>;

export const outpostSegmentSchema = z.strictObject({
  kind: z.literal("outpost"),
});
export type OutpostSegment = z.infer<typeof outpostSegmentSchema>;

export const segmentSchema = z.discriminatedUnion("kind", [
  bastionSegmentSchema,
  roadSegmentSchema,
  wastelandSegmentSchema,
  outpostSegmentSchema,
]);
export type Segment = z.infer<typeof segmentSchema>;

// A hostile's kind follows from the kind of its segment, so it isn't stored.
export interface Hostile {
  segmentIndex: number;
}

export interface Tile {
  edgeTypes: EdgeTypes;
  segments: Segment[];
  // A tile carries at most one hostile (FR-22), in one of its segments (FR-26).
  hostile?: Hostile;
}
