import type { Player } from "./game-state.js";

export const red: Player = {
  id: "red",
  enforcerSupply: 4,
  pointsTotal: 12,
  hand: [],
};

export const blue: Player = {
  id: "blue",
  enforcerSupply: 3,
  pointsTotal: 5,
  hand: [],
};

export const green: Player = {
  id: "green",
  enforcerSupply: 0,
  pointsTotal: 0,
  hand: [],
};
