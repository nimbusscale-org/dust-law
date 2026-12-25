import type { GameSetupChoices } from "@dust-law/engine/src/game-setup.js";
import type { PlayerLink } from "@dust-law/server/src/messages.js";
import { useState, type ReactNode } from "react";
import type { ColoredPlayer } from "./player-colors.js";
import { PlayerLinksPage } from "./player-links-page.js";
import type { StartGameOnServer } from "./server-connection.js";
import { SetupScreen } from "./setup-screen.js";

interface StartedGame {
  // The ones the game started with, without any later change to the setup.
  readonly players: readonly ColoredPlayer[];
  readonly playerLinks: readonly PlayerLink[];
}

async function askForPlayerLinks(
  { players, tilesPerPlayer }: GameSetupChoices,
  startGameOnServer: StartGameOnServer,
): Promise<readonly PlayerLink[] | undefined> {
  try {
    const startGameAnswer = await startGameOnServer({
      players: [...players],
      tilesPerPlayer,
    });
    return startGameAnswer.isStarted ? startGameAnswer.playerLinks : undefined;
  } catch {
    // With no answer, the page treats the game as not started, so the host can try again.
    return undefined;
  }
}

// The page a person opens to set up and start a game.
export function HostPage({
  appAddress,
  startGameOnServer,
}: {
  readonly appAddress: string;
  readonly startGameOnServer: StartGameOnServer;
}): ReactNode {
  const [startedGame, setStartedGame] = useState<StartedGame>();
  if (startedGame !== undefined) {
    return <PlayerLinksPage {...startedGame} appAddress={appAddress} />;
  }
  return (
    <SetupScreen
      startGame={async (gameSetupChoices) => {
        const playerLinks = await askForPlayerLinks(
          gameSetupChoices,
          startGameOnServer,
        );
        if (playerLinks !== undefined) {
          const players = gameSetupChoices.players.map(
            ({ displayName, playerColor }) => ({
              id: displayName,
              playerColor,
            }),
          );
          setStartedGame({ players, playerLinks });
        }
        return playerLinks !== undefined;
      }}
    />
  );
}
