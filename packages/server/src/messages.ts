import type { LaidTile } from "@dust-law/engine/src/board.js";
import type { GameState, Player } from "@dust-law/engine/src/game-state.js";
import { z } from "zod";

// Meets FR-107.
const playerColorSchema = z.enum([
  "red",
  "blue",
  "green",
  "orange",
  "purple",
  "teal",
  "pink",
  "brown",
]);

export type PlayerColor = z.infer<typeof playerColorSchema>;

// Meets FR-116-1. Counts code points, so a letter outside the most common 65,536 is one character,
// though its length is 2.
function isDisplayName(text: string): boolean {
  const characterCount = Array.from(text).length;
  // Otherwise a name of only invisible characters would show as blank.
  const hasVisibleCharacter = /[^\s\p{Cc}\p{Cf}]/u.test(text);
  return hasVisibleCharacter && characterCount <= 20 && text === text.trim();
}

const gameSetupPlayerSchema = z.strictObject({
  // Unicode can write one name in two ways, such as an accented letter as one character or two.
  // Normalizing makes them the same name (FR-106).
  displayName: z.string().normalize("NFC").refine(isDisplayName),
  playerColor: playerColorSchema,
});

type GameSetupPlayer = z.infer<typeof gameSetupPlayerSchema>;

function areAllDifferent(
  players: readonly GameSetupPlayer[],
  key: keyof GameSetupPlayer,
): boolean {
  return new Set(players.map((player) => player[key])).size === players.length;
}

export const startGameMessageSchema = z.strictObject({
  // The host is first.
  players: z
    .array(gameSetupPlayerSchema)
    // FR-13, FR-105.
    .min(2)
    .max(5)
    // FR-106.
    .refine((players) => areAllDifferent(players, "displayName"))
    // FR-126.
    .refine((players) => areAllDifferent(players, "playerColor")),
  // FR-11.
  tilesPerPlayer: z.int().min(10).max(40),
});

export type StartGameMessage = z.infer<typeof startGameMessageSchema>;

const spaceSchema = z.strictObject({ x: z.int(), y: z.int() });

const enforcerSegmentSchema = z.strictObject({
  space: spaceSchema,
  type: z.enum(["bastion", "road", "wasteland", "outpost"]),
  index: z.int().min(0),
});

const handIndexSchema = z.int().min(0);

// The strict objects refuse a playerId, so a client can't say who it acts for (TR-14).
export const actionMessageSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("lay"),
    handIndex: handIndexSchema,
    space: spaceSchema,
    rotation: z.literal([0, 90, 180, 270]),
  }),
  z.strictObject({ type: z.literal("discard"), handIndex: handIndexSchema }),
  z.strictObject({ type: z.literal("deploy"), segment: enforcerSegmentSchema }),
  z.strictObject({ type: z.literal("skipDeploy") }),
  z.strictObject({
    type: z.literal("leaveGarrison"),
    segment: enforcerSegmentSchema,
  }),
  z.strictObject({ type: z.literal("skipGarrison") }),
]);

export type ActionMessage = z.infer<typeof actionMessageSchema>;

export const playerLinkAuthSchema = z.strictObject({
  linkCode: z.string(),
  // Tells whether two connections come from the same page (FR-113).
  pageId: z.string().min(1).max(100),
});

export type PlayerLinkAuth = z.infer<typeof playerLinkAuthSchema>;

// On the connection of a host who's starting a game, which has no player link.
export const hostAuthSchema = z.strictObject({});

export interface PlayerLink {
  readonly playerId: string;
  readonly linkCode: string;
}

export type StartGameAnswer =
  | {
      readonly isStarted: true;
      // In the sequence of the message's players.
      readonly playerLinks: readonly PlayerLink[];
    }
  | { readonly isStarted: false };

export interface ActAnswer {
  readonly isApplied: boolean;
}

export interface PlayerViewPlayer extends Pick<
  Player,
  "id" | "enforcerSupply" | "pointsTotal"
> {
  readonly playerColor: PlayerColor;
  readonly handCount: number;
}

export interface PlayerView extends Pick<
  GameState,
  | "deployedEnforcers"
  | "scoredFeatures"
  | "bountiesInPlay"
  | "bountyClaims"
  | "tileSupply"
  | "currentPlayerId"
  | "discards"
  | "step"
> {
  // The player it's for.
  readonly playerId: string;
  // That player's own tiles.
  readonly hand: Player["hand"];
  // A list, since Socket.IO would send the board's map as an empty object.
  readonly laidTiles: readonly LaidTile[];
  // In turn order.
  readonly players: readonly PlayerViewPlayer[];
}

export interface ServerEvents {
  readonly playerView: (playerView: PlayerView) => void;
  readonly openedSomewhereElse: () => void;
  readonly gameNotAvailable: () => void;
}

export interface ClientEvents {
  readonly startGame: (
    message: StartGameMessage,
    answer: (startGameAnswer: StartGameAnswer) => void,
  ) => void;
  readonly act: (
    message: ActionMessage,
    answer: (actAnswer: ActAnswer) => void,
  ) => void;
}
