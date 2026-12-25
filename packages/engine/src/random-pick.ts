import type { RandomNumberGenerator } from "./random-number-generator.js";

export function pickByWeight<Item>(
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

export function pickEvenly<Item>(
  items: readonly Item[],
  randomNumberGenerator: RandomNumberGenerator,
): Item | undefined {
  return pickByWeight(items, () => 1, randomNumberGenerator);
}

// Gives the items in the sequence they were picked, so picking all of them shuffles them.
export function pickSeveral<Item>(
  items: readonly Item[],
  count: number,
  randomNumberGenerator: RandomNumberGenerator,
): readonly Item[] {
  const itemsLeft = [...items];
  const picked: Item[] = [];
  while (picked.length < count && itemsLeft.length > 0) {
    const index = pickEvenly([...itemsLeft.keys()], randomNumberGenerator) ?? 0;
    picked.push(...itemsLeft.splice(index, 1));
  }
  return picked;
}
