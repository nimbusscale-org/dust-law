import {
  composeDisplayName,
  DEFAULT_TILES_PER_PLAYER,
  PLAYER_COLORS,
  type GameSetupChoices,
  type GameSetupPlayer,
} from "@dust-law/engine/src/game-setup.js";

export interface DraftPlayer extends GameSetupPlayer {
  // Stays the same when another player is removed, unlike the player's place in the list.
  readonly rowId: number;
}

export interface GameSetupDraft {
  // The host is first.
  readonly players: readonly DraftPlayer[];
  // As typed, so it can be empty or not a number.
  readonly tilesPerPlayer: string;
}

export function addPlayer(draft: GameSetupDraft): GameSetupDraft {
  const { players } = draft;
  const playerColor = PLAYER_COLORS.find((color) =>
    players.every((player) => player.playerColor !== color),
  );
  if (playerColor === undefined) {
    throw new Error("Every player color is taken.");
  }
  const rowId = Math.max(0, ...players.map((player) => player.rowId)) + 1;
  return {
    ...draft,
    players: [...players, { rowId, displayName: "", playerColor }],
  };
}

export function changePlayer(
  draft: GameSetupDraft,
  rowId: number,
  changes: Partial<GameSetupPlayer>,
): GameSetupDraft {
  return {
    ...draft,
    players: draft.players.map((player) =>
      player.rowId === rowId ? { ...player, ...changes } : player,
    ),
  };
}

export function removePlayer(
  draft: GameSetupDraft,
  rowId: number,
): GameSetupDraft {
  return {
    ...draft,
    players: draft.players.filter((player) => player.rowId !== rowId),
  };
}

// Meets FR-5, FR-12 and FR-123.
export const NEW_DRAFT: GameSetupDraft = addPlayer({
  players: [],
  tilesPerPlayer: String(DEFAULT_TILES_PER_PLAYER),
});

export function choicesIn({
  players,
  tilesPerPlayer,
}: GameSetupDraft): GameSetupChoices {
  return {
    players: players.map(({ displayName, playerColor }) => ({
      displayName: composeDisplayName(displayName),
      playerColor,
    })),
    tilesPerPlayer: Number(tilesPerPlayer),
  };
}
