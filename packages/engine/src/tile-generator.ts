import type { Board } from "./board.js";
import { findPlacements } from "./placement.js";
import type { RandomNumberGenerator } from "./random-number-generator.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { Shape } from "./shape-catalog.js";
import type { HostileSegment, HostileSegmentType, Tile } from "./tile.js";

function pickByWeight<Item>(
  items: readonly Item[],
  weightOf: (item: Item) => number,
  randomNumberGenerator: RandomNumberGenerator,
): Item | undefined {
  const totalWeight = items.reduce((sum, item) => sum + weightOf(item), 0);
  let remaining = randomNumberGenerator() * totalWeight;
  for (const item of items) {
    remaining -= weightOf(item);
    if (remaining < 0) {
      return item;
    }
  }
  // An empty list has no item to pick, so this gives undefined. With a list that has items, rounding
  // in the subtractions can leave a little over after the last one, so this gives the last one.
  return items.at(-1);
}

function pickEvenly<Item>(
  items: readonly Item[],
  randomNumberGenerator: RandomNumberGenerator,
): Item | undefined {
  return pickByWeight(items, () => 1, randomNumberGenerator);
}

function hostileSegmentsOfType(
  type: HostileSegmentType,
  segments: readonly unknown[],
): HostileSegment[] {
  return Array.from(segments.keys(), (index) => ({ type, index }));
}

function pickHostileSegment(
  tile: Tile,
  randomNumberGenerator: RandomNumberGenerator,
): HostileSegment | undefined {
  // A tile with none of these segments gets no hostile (FR-34).
  const choicesByKind = [
    hostileSegmentsOfType("bastion", tile.bastionSegments),
    hostileSegmentsOfType("road", tile.roadSegments),
    hostileSegmentsOfType("wasteland", tile.wastelandSegments),
  ].filter((choices) => choices.length > 0);
  // The kind is picked before the segment, so a kind with more segments isn't likelier (FR-35).
  const choices = pickEvenly(choicesByKind, randomNumberGenerator) ?? [];
  // FR-36.
  return pickEvenly(choices, randomNumberGenerator);
}

// Meets FR-32 and FR-33. A shape's fit is checked only once it's picked, so a draw doesn't spend
// time on every shape. Dropping a shape that doesn't fit and picking again gives the shapes that
// fit the same chances as a pick among them alone.
function pickFittingShape(
  board: Board,
  shapes: readonly Shape[],
  randomNumberGenerator: RandomNumberGenerator,
): Shape {
  const picked = pickByWeight(
    shapes,
    ({ weight }) => weight,
    randomNumberGenerator,
  );
  if (picked === undefined) {
    throw new Error("No shape in the shape catalog fits the board.");
  }
  if (findPlacements(board, picked.tile).length > 0) {
    return picked;
  }
  const otherShapes = shapes.filter((shape) => shape !== picked);
  return pickFittingShape(board, otherShapes, randomNumberGenerator);
}

export function drawTile(
  board: Board,
  randomNumberGenerator: RandomNumberGenerator,
): Tile {
  const { hostileChance, shapes } = shapeCatalog;
  const { tile } = pickFittingShape(board, shapes, randomNumberGenerator);
  // FR-34.
  if (randomNumberGenerator() >= hostileChance) {
    return tile;
  }
  const hostileSegment = pickHostileSegment(tile, randomNumberGenerator);
  return hostileSegment === undefined ? tile : { ...tile, hostileSegment };
}
