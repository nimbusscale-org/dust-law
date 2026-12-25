import { expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import { applyAction } from "./engine.js";
import type { Action } from "./engine.js";
import type { EnforcerSegment, GameState } from "./game-state.js";
import { createRandomNumberGenerator } from "./random-number-generator.js";
import type { Rotation } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { HostileSegment, Tile } from "./tile.js";

type PlayerId = "red" | "blue";

function shapeTile(shapeId: string, hostileSegment?: HostileSegment): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return hostileSegment === undefined
    ? shape.tile
    : { ...shape.tile, hostileSegment };
}

// The hands hold every tile the game has left, so the points don't depend on what a seed draws.
const OPENING: GameState = {
  board: layTile(emptyBoard, { x: 0, y: 0 }, shapeTile("open"), 0),
  players: [
    {
      id: "red",
      enforcerSupply: 7,
      pointsTotal: 0,
      hand: [shapeTile("wall-gate"), shapeTile("wall"), shapeTile("open")],
    },
    {
      id: "blue",
      enforcerSupply: 7,
      pointsTotal: 0,
      hand: [
        shapeTile("road-straight", { type: "road", index: 0 }),
        shapeTile("outpost"),
        shapeTile("open"),
      ],
    },
  ],
  deployedEnforcers: [],
  scoredFeatures: [],
  bountiesInPlay: ["Big Walls", "Clear the Road", "Lockdown"],
  bountyClaims: [],
  tileSupply: 0,
  currentPlayerId: "red",
  discards: [],
  step: { name: "lay" },
};

// Each player lays their hand from its first tile to its last.
function lay(
  playerId: PlayerId,
  x: number,
  y: number,
  rotation: Rotation = 0,
): Action {
  return { type: "lay", playerId, handIndex: 0, space: { x, y }, rotation };
}

function segmentAt(
  type: EnforcerSegment["type"],
  x: number,
  y: number,
): EnforcerSegment {
  return { space: { x, y }, type, index: 0 };
}

function deploy(playerId: PlayerId, segment: EnforcerSegment): Action {
  return { type: "deploy", playerId, segment };
}

interface ScriptedTurn {
  readonly title: string;
  readonly actions: readonly Action[];
  readonly red: number;
  readonly blue: number;
}

const TURNS: readonly ScriptedTurn[] = [
  {
    title: "Red starts a bastion with a gate",
    actions: [lay("red", 1, 0), deploy("red", segmentAt("bastion", 1, 0))],
    red: 0,
    blue: 0,
  },
  {
    title: "Blue makes the gate's road longer, with a raider camp on it",
    actions: [lay("blue", 1, 1), deploy("blue", segmentAt("road", 1, 1))],
    red: 0,
    blue: 0,
  },
  {
    title: "Red finishes the bastion of 2 tiles, for 4 points",
    actions: [
      lay("red", 1, -1, 180),
      deploy("red", segmentAt("wasteland", 1, -1)),
      {
        type: "leaveGarrison",
        playerId: "red",
        segment: segmentAt("bastion", 1, 0),
      },
    ],
    red: 4,
    blue: 0,
  },
  {
    // The road's 2 points are split with the raider camp. Clear the Road is 4 points.
    title:
      "Blue finishes the road, for 1 point and a bounty, and Red gets a garrison bonus",
    actions: [lay("blue", 1, 2), deploy("blue", segmentAt("outpost", 1, 2))],
    red: 6,
    blue: 5,
  },
  {
    // Red's ranger is in the wasteland the tile joins, so there's nothing to deploy on.
    title: "Red lays a tile that finishes nothing",
    actions: [lay("red", 0, -1)],
    red: 6,
    blue: 5,
  },
  {
    // The bastion counts for the wastelands on both sides of its gate, 3 points each. The outpost
    // isn't finished, so it gives none.
    title: "Blue lays the last tile, and both rangers score",
    actions: [lay("blue", 2, 0), deploy("blue", segmentAt("wasteland", 2, 0))],
    red: 9,
    blue: 8,
  },
];

it("a whole game from fixed actions ends with the right points totals", () => {
  const generator = createRandomNumberGenerator(1);
  let gameState = OPENING;
  const pointsAfterTurns: Omit<ScriptedTurn, "actions">[] = [];

  for (const { title, actions } of TURNS) {
    for (const action of actions) {
      const next = applyAction(gameState, action, generator);
      if (next === undefined) {
        throw new Error(`The engine rejected ${JSON.stringify(action)}.`);
      }
      gameState = next;
    }
    const [red, blue] = gameState.players;
    pointsAfterTurns.push({
      title,
      red: red?.pointsTotal ?? -1,
      blue: blue?.pointsTotal ?? -1,
    });
  }

  // FR-66, FR-68, FR-76, FR-81, FR-88, FR-90.
  expect(pointsAfterTurns).toEqual(
    TURNS.map(({ title, red, blue }) => ({ title, red, blue })),
  );
  // FR-91.
  expect(gameState.step).toEqual({ name: "ended", winnerIds: ["red"] });
  // FR-75, FR-88: only Red's garrison is still on the board.
  expect(gameState.players.map(({ enforcerSupply }) => enforcerSupply)).toEqual(
    [6, 7],
  );
});
