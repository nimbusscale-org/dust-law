import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { BOUNTIES, checkBounties } from "./bounty.js";
import type { BountyClaim } from "./bounty.js";
import { deployEnforcer } from "./deploy.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
  Player,
} from "./game-state.js";
import { canLayTile } from "./placement.js";
import type { Rotation } from "./rotation.js";
import { scoreFeature, scoreLaidTile } from "./score.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { HostileSegment, Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
  readonly rotation?: Rotation;
  readonly hostileSegment?: HostileSegment;
}

const ROAD_HOSTILE: HostileSegment = { type: "road", index: 0 };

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

// Two bastions of 2 tiles each: one at 0, 0 and 0, 1, the other at 0, 2 and 0, 3.
const twoBastions: readonly LaidShape[] = [
  { shapeId: "wall", at: [0, 0], rotation: 180 },
  { shapeId: "wall", at: [0, 1] },
  { shapeId: "wall", at: [0, 2], rotation: 180 },
  { shapeId: "wall", at: [0, 3] },
];
const redGarrisons = [garrison("red", [0, 0]), garrison("red", [0, 2])];
const blueGarrisons = [garrison("blue", [0, 1]), garrison("blue", [0, 3])];

it("offers the eight bounties", () => {
  // FR-80.
  expect(BOUNTIES).toEqual([
    { name: "Big Walls", points: 6 },
    { name: "Long Haul", points: 5 },
    { name: "Clean Sweep", points: 5 },
    { name: "Clear the Road", points: 4 },
    { name: "Frontier", points: 5 },
    { name: "Full Patrol", points: 6 },
    { name: "Lockdown", points: 5 },
    { name: "All Hands", points: 4 },
  ]);
});

describe("Lockdown", () => {
  it.each<{
    title: string;
    enforcers: readonly DeployedEnforcer[];
    claims: readonly string[];
  }>([
    {
      title: "is met by a player with two garrisons",
      enforcers: redGarrisons,
      claims: ["Lockdown: red 5"],
    },
    {
      title: "isn't met by a garrison and a judge that isn't one",
      enforcers: [garrison("red", [0, 0]), enforcer("red", "bastion", [0, 2])],
      claims: [],
    },
    {
      title: "isn't met by two players with one garrison each",
      enforcers: [garrison("red", [0, 0]), garrison("blue", [0, 3])],
      claims: [],
    },
  ])("$title", ({ enforcers, claims }) => {
    const step = checkBounties(gameWith(twoBastions, enforcers), "green");

    // FR-79, FR-80, FR-84.
    expect(claimTexts(step.claims)).toEqual(claims);
  });
});

describe("All Hands", () => {
  it.each<{ currentPlayerId: string; claims: readonly string[] }>([
    { currentPlayerId: "red", claims: ["All Hands: red 4"] },
    { currentPlayerId: "blue", claims: ["All Hands: blue 4"] },
    { currentPlayerId: "green", claims: [] },
  ])(
    "is checked only for the current player, $currentPlayerId",
    ({ currentPlayerId, claims }) => {
      const game = gameWith(twoBastions, [
        garrison("red", [0, 0]),
        enforcer("blue", "bastion", [0, 3]),
      ]);
      const step = checkBounties(
        {
          ...game,
          players: game.players.map((player) =>
            player.id === "green" ? player : { ...player, enforcerSupply: 0 },
          ),
        },
        currentPlayerId,
      );

      // FR-79, FR-80.
      expect(claimTexts(step.claims)).toEqual(claims);
    },
  );

  it("isn't met by a last enforcer that went back when its feature was scored", () => {
    const laidSpace = { x: 2, y: 0 };
    const game = gameWith(roadOf(3), []);
    const deployed = deployEnforcer(
      {
        ...game,
        players: game.players.map((player) => ({
          ...player,
          enforcerSupply: 1,
        })),
      },
      {
        playerId: "red",
        laidSpace,
        segment: { space: laidSpace, type: "road", index: 1 },
      },
    );
    if (deployed === undefined) {
      throw new Error("The engine refused the deploy.");
    }
    const scoring = scoreLaidTile(deployed, laidSpace);

    // FR-69, FR-80.
    expect(scoring.scoredFeatures).toHaveLength(1);
    expect(claimTexts(checkBounties(scoring.gameState, "red").claims)).toEqual(
      [],
    );
  });
});

describe("a claimed bounty's points", () => {
  it("are split between two players, rounded down", () => {
    const { gameState, claims } = checkBounties(
      gameWith(twoBastions, [...redGarrisons, ...blueGarrisons]),
      "green",
    );

    // FR-82.
    expect(claimTexts(claims)).toEqual(["Lockdown: blue 2, red 2"]);
    expect(pointsTotals(gameState)).toEqual({ red: 2, blue: 2, green: 0 });
  });

  it("can round down to 0, and the bounty is claimed then too", () => {
    const names = ["black", "blue", "green", "red", "white"];
    // Five riders tie with the raider camp, so each player gets 1 of the road's 6 points.
    const { gameState } = scoreFeature(
      {
        ...gameWith(
          roadOf(6, 1),
          names.map((name, x) =>
            enforcer(name, "road", [x, 0], x === 0 ? 1 : 0),
          ),
        ),
        players: names.map((id) => ({
          id,
          enforcerSupply: 3,
          pointsTotal: 0,
          hand: [],
        })),
      },
      { space: { x: 1, y: 0 }, type: "road", index: 0 },
    );
    const step = checkBounties(gameState, "red");

    // FR-82.
    expect(claimTexts(step.claims)).toEqual([
      "Clear the Road: black 0, blue 0, green 0, red 0, white 0",
      "Long Haul: black 1, blue 1, green 1, red 1, white 1",
    ]);
    // FR-83.
    expect(step.gameState.bountiesInPlay).not.toContain("Clear the Road");
  });
});

describe("the bounties in play", () => {
  it("lose a claimed bounty for the rest of the game", () => {
    const game = gameWith(twoBastions, redGarrisons);
    const first = checkBounties(game, "red");
    const second = checkBounties(
      {
        ...first.gameState,
        deployedEnforcers: [...redGarrisons, ...blueGarrisons],
      },
      "blue",
    );

    // FR-83.
    expect([...first.gameState.bountiesInPlay].sort()).toEqual([
      "All Hands",
      "Big Walls",
      "Clean Sweep",
      "Clear the Road",
      "Frontier",
      "Full Patrol",
      "Long Haul",
    ]);
    expect(second.claims).toEqual([]);
    expect(second.gameState.bountiesInPlay).toEqual(
      first.gameState.bountiesInPlay,
    );
    // FR-81.
    expect(pointsTotals(second.gameState)).toEqual({
      red: 5,
      blue: 0,
      green: 0,
    });
    // FR-101: the game state keeps who claimed each bounty.
    expect(claimTexts(first.gameState.bountyClaims)).toEqual([
      "Lockdown: red 5",
    ]);
    expect(second.gameState.bountyClaims).toEqual(first.gameState.bountyClaims);
    // TD-1: a bounty step returns a new game state, and leaves the one it's given as it was.
    expect(game.bountiesInPlay).toHaveLength(8);
    expect(game.bountyClaims).toEqual([]);
    expect(pointsTotals(game)).toEqual({ red: 0, blue: 0, green: 0 });
  });

  it("are the only ones checked", () => {
    const step = checkBounties(
      {
        ...gameWith(twoBastions, redGarrisons),
        bountiesInPlay: ["Big Walls", "All Hands"],
      },
      "red",
    );

    // FR-79.
    expect(step.claims).toEqual([]);
    expect(step.gameState.bountiesInPlay).toEqual(["Big Walls", "All Hands"]);
    expect(pointsTotals(step.gameState)).toEqual({ red: 0, blue: 0, green: 0 });
  });
});
