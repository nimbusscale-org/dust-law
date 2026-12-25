import { boardFromLaidTiles } from "@dust-law/engine/src/board.js";
import { askedPlayerId } from "@dust-law/engine/src/engine.js";
import type { PlayerView } from "@dust-law/server/src/messages.js";
import {
  pickFromHand,
  rotatePickedTile,
  type PickedTile,
} from "./picked-tile.js";
import {
  eventsAfter,
  NO_RECENT_EVENTS,
  type RecentEvents,
} from "./recent-events.js";
import type { ShownGame } from "./shown-game.js";

export interface ServerGame extends RecentEvents {
  readonly playerView: PlayerView;
  // Undefined while the game isn't waiting for this page's player to lay a tile.
  readonly pickedTile: PickedTile | undefined;
  // True from when the server rejects a choice until a later one is applied (FR-129).
  readonly isChoiceRejected: boolean;
}

function isWaitingForViewer(playerView: PlayerView): boolean {
  return (
    playerView.step.name !== "ended" &&
    askedPlayerId(playerView) === playerView.playerId
  );
}

function pickTile(
  playerView: PlayerView,
  handIndex: number,
): PickedTile | undefined {
  return isWaitingForViewer(playerView)
    ? pickFromHand(playerView, handIndex)
    : undefined;
}

// True when no tile was laid or discarded, and no choice was made, between the two views.
function isSameStep(one: PlayerView, other: PlayerView): boolean {
  const [oneProgress, otherProgress] = [one, other].map(
    ({ laidTiles, discards, step }) =>
      [
        laidTiles.length,
        discards.length,
        step.name,
        step.name === "garrison" ? step.choices.length : 0,
      ].join(),
  );
  return oneProgress === otherProgress;
}

export function receivePlayerView(
  // Undefined before the page's first player view.
  game: ServerGame | undefined,
  playerView: PlayerView,
  hasMissedViews: boolean,
): ServerGame {
  // The player keeps the tile they picked, and how they rotated it.
  if (game !== undefined && isSameStep(game.playerView, playerView)) {
    return { ...game, playerView };
  }
  const recentEvents =
    game === undefined || hasMissedViews
      ? NO_RECENT_EVENTS
      : eventsAfter(game, game.playerView, playerView);
  return {
    ...recentEvents,
    playerView,
    pickedTile: pickTile(playerView, 0),
    isChoiceRejected: false,
  };
}

export function rejectChoiceInGame(game: ServerGame): ServerGame {
  return { ...game, isChoiceRejected: true };
}

export function pickTileInGame(
  game: ServerGame,
  handIndex: number,
): ServerGame {
  return { ...game, pickedTile: pickTile(game.playerView, handIndex) };
}

export function rotateTileInServerGame(game: ServerGame): ServerGame {
  return {
    ...game,
    pickedTile: game.pickedTile && rotatePickedTile(game.pickedTile),
  };
}

export function showServerGame({
  playerView,
  ...others
}: ServerGame): ShownGame {
  return {
    ...others,
    gameView: {
      ...playerView,
      board: boardFromLaidTiles(playerView.laidTiles),
    },
    offersChoices: isWaitingForViewer(playerView),
  };
}
