import type { ActionMessage } from "@dust-law/server/src/messages.js";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { GameScreen } from "./game-screen.js";
import { MessagePage } from "./message-page.js";
import { PlayerName } from "./player-name.js";
import type {
  OpenPlayerLink,
  PlayerLinkConnection,
} from "./server-connection.js";
import {
  pickTileInGame,
  receivePlayerView,
  rejectChoiceInGame,
  rotateTileInServerGame,
  showServerGame,
  type ServerGame,
} from "./server-game.js";
import type { ChoiceHandlers } from "./shown-game.js";

type PageContent =
  | { readonly type: "message"; readonly message: string }
  | { readonly type: "game"; readonly game: ServerGame };

type UpdateGame = (game: ServerGame) => ServerGame;

// Updates the newest game, not the one last rendered. A tap can come after a player view has arrived
// and before React has rendered it, and would otherwise put the old game back.
function updateShown(update: UpdateGame): (shown: PageContent) => PageContent {
  return (shown) =>
    shown.type === "game" ? { type: "game", game: update(shown.game) } : shown;
}

function makeChoiceHandlers(
  game: ServerGame,
  updateGame: (update: UpdateGame) => void,
  act: (message: ActionMessage) => void,
): ChoiceHandlers {
  const { playerView, pickedTile } = game;
  return {
    onChooseHandTile: (handIndex) => {
      // In the discard step, a tap on a tile discards it (FR-47).
      if (playerView.step.name === "discard") {
        act({ type: "discard", handIndex });
      } else {
        updateGame((newest) => pickTileInGame(newest, handIndex));
      }
    },
    onRotate: () => {
      updateGame(rotateTileInServerGame);
    },
    onChooseSpace: ({ x, y }) => {
      if (pickedTile !== undefined) {
        const { handIndex, rotation } = pickedTile;
        act({ type: "lay", handIndex, space: { x, y }, rotation });
      }
    },
    onChooseSegment: (segment) => {
      act({ type: "deploy", segment });
    },
    onSkip: () => {
      act({ type: "skipDeploy" });
    },
    onChooseGarrison: (segment) => {
      act({ type: "leaveGarrison", segment });
    },
    onLeaveNoGarrison: () => {
      act({ type: "skipGarrison" });
    },
  };
}

function usePlayerLink(linkCode: string, openPlayerLink: OpenPlayerLink) {
  const [content, setContent] = useState<PageContent>({
    type: "message",
    message: "Opening the game…",
  });
  const connectionRef = useRef<PlayerLinkConnection>(null);

  useEffect(() => {
    const showMessage = (message: string): void => {
      setContent({ type: "message", message });
    };
    const connection = openPlayerLink(linkCode, {
      onPlayerView: (playerView, hasMissedViews) => {
        setContent((shown) => ({
          type: "game",
          game: receivePlayerView(
            shown.type === "game" ? shown.game : undefined,
            playerView,
            hasMissedViews,
          ),
        }));
      },
      onActionRejected: () => {
        setContent(updateShown(rejectChoiceInGame));
      },
      // Meets FR-113.
      onOpenedSomewhereElse: () => {
        showMessage("This game was opened somewhere else.");
      },
      // Meets FR-117.
      onGameNotAvailable: () => {
        showMessage(
          "This game is no longer available. It may have timed out, or the server may have restarted.",
        );
      },
    });
    connectionRef.current = connection;
    return () => {
      connection.close();
    };
  }, [linkCode, openPlayerLink]);

  return {
    content,
    updateGame: (update: UpdateGame): void => {
      setContent(updateShown(update));
    },
    act: (message: ActionMessage): void => {
      connectionRef.current?.act(message);
    },
  };
}

// The page a player link opens.
export function PlayerPage({
  linkCode,
  openPlayerLink,
}: {
  readonly linkCode: string;
  readonly openPlayerLink: OpenPlayerLink;
}): ReactNode {
  const { content, updateGame, act } = usePlayerLink(linkCode, openPlayerLink);
  if (content.type === "message") {
    return <MessagePage message={content.message} />;
  }
  const { game } = content;
  const { playerId } = game.playerView;
  return (
    <GameScreen
      game={showServerGame(game)}
      choiceHandlers={makeChoiceHandlers(game, updateGame, act)}
      panelHeading={
        <>
          <div data-viewer={playerId}>
            You play as <PlayerName name={playerId} />
          </div>
          {/* Meets FR-129. */}
          {game.isChoiceRejected && (
            <p className="rejected-choice" data-rejected-choice role="alert">
              That choice isn&apos;t allowed. Choose again.
            </p>
          )}
        </>
      }
    />
  );
}
