import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { BOUNTIES, checkBounties } from "./bounty.js";
import type { BountyClaim } from "./bounty.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
  Player,
} from "./game-state.js";
import { canLayTile } from "./placement.js";
import type { Rotation } from "./rotation.js";
import { scoreFeature } from "./score.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { HostileSegment, Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
  readonly rotation?: Rotation;
  readonly hostileSegment?: HostileSegment;
}

const ROAD_HOSTILE: HostileSegment = { type: "road", index: 0 };
const BASTION_HOSTILE: HostileSegment = { type: "bastion", index: 0 };

const PLAYERS: readonly Player[] = ["red", "blue", "green"].map((id) => ({
  id,
  enforcerSupply: 3,
  pointsTotal: 0,
  hand: [],
}));

function tileOfShape(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function layShapes(board: Board, laidShapes: readonly LaidShape[]): Board {
  let grown = board;
  for (const { shapeId, at, rotation = 0, hostileSegment } of laidShapes) {
    const [x, y] = at;
    const shapeTile = tileOfShape(shapeId);
    const tile =
      hostileSegment === undefined
        ? shapeTile
        : { ...shapeTile, hostileSegment };
    if (grown !== emptyBoard && !canLayTile(grown, { x, y }, tile, rotation)) {
      throw new Error(
        `${shapeId} can't be laid at ${String(x)}, ${String(y)}.`,
      );
    }
    grown = layTile(grown, { x, y }, tile, rotation);
  }
  return grown;
}

function gameWith(
  laidShapes: readonly LaidShape[],
  deployedEnforcers: readonly DeployedEnforcer[],
): GameState {
  return {
    board: layShapes(emptyBoard, laidShapes),
    players: PLAYERS,
    deployedEnforcers,
    scoredFeatures: [],
    bountiesInPlay: BOUNTIES.map(({ name }) => name),
    bountyClaims: [],
    tileSupply: 0,
    currentPlayerId: "red",
    discards: [],
    step: { name: "lay" },
  };
}

function enforcer(
  playerId: string,
  type: EnforcerSegment["type"],
  [x, y]: readonly [x: number, y: number],
  index = 0,
): DeployedEnforcer {
  return { playerId, segment: { space: { x, y }, type, index } };
}

function garrison(
  playerId: string,
  at: readonly [x: number, y: number],
): DeployedEnforcer {
  return { ...enforcer(playerId, "bastion", at), isGarrison: true };
}

// Sorted text, since the order of the claims and of their awards isn't part of the result.
function claimTexts(claims: readonly BountyClaim[]): readonly string[] {
  return claims
    .map(({ bountyName, awards }) => {
      const awardTexts = awards.map(
        ({ playerId, points }) => `${playerId} ${String(points)}`,
      );
      return `${bountyName}: ${awardTexts.sort().join(", ")}`;
    })
    .sort();
}

function pointsTotals({ players }: GameState): Record<string, number> {
  return Object.fromEntries(
    players.map(({ id, pointsTotal }) => [id, pointsTotal]),
  );
}

// A finished road along y = 0 that's worth 1 point per tile. Its raider camps are on the tiles after
// its first.
function roadOf(tileCount: number, camps = 0): readonly LaidShape[] {
  const middle = Array.from({ length: tileCount - 2 }, (unused, index) => ({
    shapeId: "road-straight",
    at: [index + 1, 0] as const,
    rotation: 90 as const,
    ...(index < camps ? { hostileSegment: ROAD_HOSTILE } : {}),
  }));
  return [
    { shapeId: "road-junction", at: [0, 0] },
    ...middle,
    { shapeId: "road-junction", at: [tileCount - 1, 0], rotation: 180 },
  ];
}

// The same road, with its first tile a gate of a bastion that reaches one tile further west.
function roadFromBastion(tileCount: number, camps: number): LaidShape[] {
  return [
    { shapeId: "wall", at: [-1, 0], rotation: 90 },
    { shapeId: "wall-gate", at: [0, 0], rotation: 270 },
    ...roadOf(tileCount, camps).slice(1),
  ];
}

// A finished bastion along y = 0. Its strongholds are on its first tiles.
function bastionOf(tileCount: number, strongholds = 0): readonly LaidShape[] {
  const bands = Array.from({ length: tileCount - 2 }, (unused, index) => ({
    shapeId: "band",
    at: [index + 1, 0] as const,
    rotation: 90 as const,
  }));
  const shapes: readonly LaidShape[] = [
    { shapeId: "wall", at: [0, 0], rotation: 90 },
    ...bands,
    { shapeId: "wall", at: [tileCount - 1, 0], rotation: 270 },
  ];
  return shapes.map((shape, index) =>
    index < strongholds ? { ...shape, hostileSegment: BASTION_HOSTILE } : shape,
  );
}

describe("the bounties for one scored feature", () => {
  it.each<{
    title: string;
    laidShapes: readonly LaidShape[];
    // The first one is on the feature to score.
    enforcers: readonly [DeployedEnforcer, ...DeployedEnforcer[]];
    claims: readonly string[];
  }>([
    {
      title: "a bastion of 6 tiles meets Big Walls",
      laidShapes: bastionOf(6),
      enforcers: [enforcer("red", "bastion", [0, 0])],
      claims: ["Big Walls: red 6"],
    },
    {
      title: "a bastion of 5 tiles meets nothing",
      laidShapes: bastionOf(5),
      enforcers: [enforcer("red", "bastion", [0, 0])],
      claims: [],
    },
    {
      // The bastion has both segments of twin-corner.
      title: "a bastion of 6 segments on 5 tiles meets nothing",
      laidShapes: [
        { shapeId: "corner", at: [0, -1], rotation: 90 },
        { shapeId: "wide", at: [1, -1], rotation: 180 },
        { shapeId: "wall", at: [2, -1], rotation: 270 },
        { shapeId: "corner", at: [1, 0], rotation: 270 },
        { shapeId: "twin-corner", at: [0, 0] },
      ],
      enforcers: [enforcer("red", "bastion", [0, -1])],
      claims: [],
    },
    {
      title: "a road of 6 tiles meets Long Haul",
      laidShapes: roadOf(6),
      enforcers: [enforcer("red", "road", [1, 0])],
      claims: ["Long Haul: red 5"],
    },
    {
      title: "a road of 5 tiles meets nothing",
      laidShapes: roadOf(5),
      enforcers: [enforcer("red", "road", [1, 0])],
      claims: [],
    },
    {
      title: "a bastion with a gang stronghold meets Clean Sweep",
      laidShapes: bastionOf(2, 1),
      enforcers: [
        enforcer("red", "bastion", [0, 0]),
        enforcer("red", "bastion", [1, 0]),
      ],
      claims: ["Clean Sweep: red 5"],
    },
    {
      title: "a bastion the gang strongholds control meets nothing",
      laidShapes: bastionOf(6, 2),
      enforcers: [enforcer("red", "bastion", [0, 0])],
      claims: [],
    },
    {
      title: "a road with a raider camp meets Clear the Road",
      laidShapes: roadOf(4, 1),
      enforcers: [
        enforcer("red", "road", [1, 0]),
        enforcer("red", "road", [2, 0]),
      ],
      claims: ["Clear the Road: red 4"],
    },
    {
      title: "a road the raider camps control meets nothing",
      laidShapes: roadOf(6, 2),
      enforcers: [enforcer("red", "road", [1, 0])],
      claims: [],
    },
  ])("$title", ({ laidShapes, enforcers, claims }) => {
    const scoring = scoreFeature(
      gameWith(laidShapes, enforcers),
      enforcers[0].segment,
    );

    // FR-79, FR-80: the player who meets a bounty here isn't the current player.
    expect(
      claimTexts(checkBounties(scoring.gameState, "green").claims),
    ).toEqual(claims);
  });
});

describe("points from the feature's own scoring", () => {
  it("counts a tied share of 1 point", () => {
    const rider = enforcer("red", "road", [1, 0]);
    const { gameState } = scoreFeature(
      gameWith(roadOf(3, 1), [rider]),
      rider.segment,
    );
    const { claims } = checkBounties(gameState, "green");

    // FR-85.
    expect(pointsTotals(gameState)).toEqual({ red: 1, blue: 0, green: 0 });
    expect(claimTexts(claims)).toEqual(["Clear the Road: red 4"]);
  });

  it("doesn't count a tied share that rounds down to 0", () => {
    // The road is worth 1 point, and its rider ties with its raider camp.
    const rider = enforcer("red", "road", [0, 0]);
    const { gameState } = scoreFeature(
      gameWith(
        [
          { shapeId: "wall-gate", at: [0, 0], hostileSegment: ROAD_HOSTILE },
          { shapeId: "outpost", at: [0, 1] },
        ],
        [rider],
      ),
      rider.segment,
    );

    // FR-85.
    expect(claimTexts(checkBounties(gameState, "green").claims)).toEqual([]);
  });

  it("doesn't count a garrison bonus", () => {
    const { gameState } = scoreFeature(
      gameWith(roadFromBastion(6, 1), [
        garrison("red", [-1, 0]),
        enforcer("blue", "road", [1, 0]),
        enforcer("blue", "road", [2, 0]),
      ]),
      { space: { x: 0, y: 0 }, type: "road", index: 0 },
    );
    const step = checkBounties(gameState, "green");

    // FR-85.
    expect(pointsTotals(gameState)).toEqual({ red: 2, blue: 6, green: 0 });
    expect(claimTexts(step.claims)).toEqual([
      "Clear the Road: blue 4",
      "Long Haul: blue 5",
    ]);
    // FR-81.
    expect(pointsTotals(step.gameState)).toEqual({
      red: 2,
      blue: 15,
      green: 0,
    });
  });
});

it("Clear the Road counts a raider camp that a garrison cancelled", () => {
  const { gameState, scoredFeature } = scoreFeature(
    gameWith(roadFromBastion(4, 1), [
      garrison("red", [-1, 0]),
      enforcer("red", "road", [1, 0]),
    ]),
    { space: { x: 0, y: 0 }, type: "road", index: 0 },
  );

  // FR-86: the road's hostiles include the cancelled one.
  expect(scoredFeature.playerCounts).toEqual([
    { playerId: "red", count: 1, cancelledHostileCount: 1 },
  ]);
  expect(scoredFeature.hostileCount).toBe(1);
  // FR-86.
  expect(claimTexts(checkBounties(gameState, "green").claims)).toEqual([
    "Clear the Road: red 4",
  ]);
});
