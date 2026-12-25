import { createContext } from "react";
import type { ColoredPlayer } from "./player-colors.js";

// The players of the game the page shows.
export const PlayersContext = createContext<readonly ColoredPlayer[]>([]);
