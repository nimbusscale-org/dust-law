import type { Board, Space } from "@dust-law/engine/src/board.js";
import type { EnforcerSegment } from "@dust-law/engine/src/game-state.js";
import type { PlayerView } from "@dust-law/server/src/messages.js";
import type { PickedTile } from "./picked-tile.js";
import type { RecentEvents } from "./recent-events.js";

export interface GameView extends Omit<PlayerView, "playerId" | "laidTiles"> {
  readonly board: Board;
}

export interface ShownGame extends RecentEvents {
  readonly gameView: GameView;
  // Undefined while the page offers no tile to lay.
  readonly pickedTile: PickedTile | undefined;
  // False on a page whose player the game isn't waiting for.
  readonly offersChoices: boolean;
}

export interface ChoiceHandlers {
  readonly onChooseHandTile: (handIndex: number) => void;
  readonly onRotate: () => void;
  readonly onChooseSpace: (space: Space) => void;
  readonly onChooseSegment: (segment: EnforcerSegment) => void;
  readonly onSkip: () => void;
  readonly onChooseGarrison: (segment: EnforcerSegment) => void;
  readonly onLeaveNoGarrison: () => void;
}
