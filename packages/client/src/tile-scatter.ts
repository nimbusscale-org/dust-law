import { outlinePolygon } from "./bastion-outline.js";
import { ROOFTOP_COLORS, type RooftopColors } from "./tile-colors.js";
import {
  distanceBetween,
  distanceToNearest,
  isInsidePolygon,
  samplePoints,
  TILE_SIZE,
  type Point,
} from "./tile-geometry.js";
import type { TileLayout } from "./tile-layout.js";

export interface Dune {
  readonly center: Point;
  readonly width: number;
}

export interface Rock {
  readonly center: Point;
  // Around 0, 0.
  readonly corners: readonly Point[];
}

export interface Rooftop {
  readonly center: Point;
  readonly width: number;
  readonly roofDepth: number;
  readonly frontHeight: number;
  readonly colors: RooftopColors;
  readonly hasVent: boolean;
}

export interface Scatter {
  readonly dunes: readonly Dune[];
  readonly rocks: readonly Rock[];
  readonly scrubs: readonly Point[];
  readonly rooftops: readonly Rooftop[];
}

// Returns a number from 0 up to, but not including, 1.
type Random = () => number;

interface Ground {
  readonly bastions: readonly (readonly Point[])[];
  readonly wallPoints: readonly Point[];
  readonly roadPoints: readonly Point[];
  readonly hostileCenter: Point | undefined;
}

interface ScatterRule {
  readonly most: number;
  readonly ground: "sand" | "bastion floor";
  readonly fromTileEdge: number;
  readonly fromWall: number;
  readonly fromRoadCenter: number;
  readonly fromEachOther: number;
}

// Each distance from the tile's edge leaves room for the item and its shadow, so the edge doesn't cut it off.
const DUNE_RULE: ScatterRule = {
  most: 4,
  ground: "sand",
  fromTileEdge: 14.5,
  fromWall: 13,
  fromRoadCenter: 15,
  fromEachOther: 22,
};
const ROCK_OR_SCRUB_RULE: ScatterRule = {
  most: 6,
  ground: "sand",
  fromTileEdge: 6.5,
  fromWall: 7,
  fromRoadCenter: 10.5,
  fromEachOther: 12,
};
const ROOFTOP_RULE: ScatterRule = {
  most: 16,
  ground: "bastion floor",
  fromTileEdge: 10.5,
  fromWall: 11,
  fromRoadCenter: 12,
  fromEachOther: 15,
};

const FROM_HOSTILE = 20;
const POINTS_TRIED = 120;
const ROCK_CORNERS = 5;

// The mulberry32 generator. Math.random takes no seed, so it would move the scatter at each drawing.
// The scatter isn't a choice in the game, so it doesn't use the game's random number generator (TR-2).
function createRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

function pickBetween(random: Random, least: number, most: number): number {
  return least + random() * (most - least);
}

function isAllowed(point: Point, rule: ScatterRule, ground: Ground): boolean {
  const isOnBastion = ground.bastions.some((polygon) =>
    isInsidePolygon(point, polygon),
  );
  return (
    isOnBastion === (rule.ground === "bastion floor") &&
    (ground.hostileCenter === undefined ||
      distanceBetween(point, ground.hostileCenter) >= FROM_HOSTILE) &&
    distanceToNearest(point, ground.wallPoints) >= rule.fromWall &&
    distanceToNearest(point, ground.roadPoints) >= rule.fromRoadCenter
  );
}

function scatterPoints(
  rule: ScatterRule,
  ground: Ground,
  random: Random,
): Point[] {
  const points: Point[] = [];
  const farEdge = TILE_SIZE - rule.fromTileEdge;
  for (
    let tried = 0;
    tried < POINTS_TRIED && points.length < rule.most;
    tried += 1
  ) {
    const point: Point = [
      pickBetween(random, rule.fromTileEdge, farEdge),
      pickBetween(random, rule.fromTileEdge, farEdge),
    ];
    if (
      distanceToNearest(point, points) >= rule.fromEachOther &&
      isAllowed(point, rule, ground)
    ) {
      points.push(point);
    }
  }
  return points;
}

function createRock(center: Point, random: Random): Rock {
  const uneven = Array.from(
    new Array<Point>(ROCK_CORNERS).keys(),
    (index): Point => {
      const angle =
        ((index + pickBetween(random, -0.25, 0.25)) / ROCK_CORNERS) *
        2 *
        Math.PI;
      const radius = pickBetween(random, 0.75, 1);
      return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.8];
    },
  );
  const xs = uneven.map(([x]) => x);
  const left = Math.min(...xs);
  const unevenWidth = Math.max(...xs) - left;
  const scale = pickBetween(random, 3, 7) / unevenWidth;
  return {
    center,
    corners: uneven.map(([x, y]) => [
      (x - left - unevenWidth / 2) * scale,
      y * scale,
    ]),
  };
}

function createRooftop(center: Point, random: Random): Rooftop {
  const colorIndex = Math.floor(random() * ROOFTOP_COLORS.length);
  return {
    center,
    width: pickBetween(random, 8, 12.5),
    roofDepth: pickBetween(random, 7, 10.5),
    frontHeight: pickBetween(random, 2, 4.5),
    colors: ROOFTOP_COLORS[colorIndex] ?? ROOFTOP_COLORS[0],
    hasVent: random() < 0.5,
  };
}

export function scatterOnTile(
  layout: TileLayout,
  hostileCenter: Point | undefined,
  seed: number,
): Scatter {
  const random = createRandom(seed);
  const ground: Ground = {
    bastions: layout.bastions.map(outlinePolygon),
    wallPoints: layout.walls.flatMap(samplePoints),
    roadPoints: layout.roads.flatMap(({ centerLine }) =>
      samplePoints(centerLine),
    ),
    hostileCenter,
  };

  const dunes = scatterPoints(DUNE_RULE, ground, random).map((center) => ({
    center,
    width: pickBetween(random, 16, 28),
  }));

  const rocks: Rock[] = [];
  const scrubs: Point[] = [];
  for (const center of scatterPoints(ROCK_OR_SCRUB_RULE, ground, random)) {
    if (random() < 2 / 3) {
      rocks.push(createRock(center, random));
    } else {
      scrubs.push(center);
    }
  }

  // From the top of the tile down, so each rooftop overlaps the ones behind it.
  const rooftops = scatterPoints(ROOFTOP_RULE, ground, random)
    .toSorted(([, oneY], [, otherY]) => oneY - otherY)
    .map((center) => createRooftop(center, random));

  return { dunes, rocks, scrubs, rooftops };
}
