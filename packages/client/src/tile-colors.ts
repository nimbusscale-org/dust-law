// The tiles are quiet, with pale sand, plain rooftops and soft shadows, because the hostiles and the
// enforcers have to be the strongest colors on the board.
export const TILE_COLORS = {
  shadow: "#3a2c22",

  sand: "#d9bd96",
  duneCrest: "#e6cfab",
  duneShade: "#c8a77c",
  rock: "#b1916c",
  rockTop: "#cbae88",
  scrub: "#a39a6b",

  roadShoulder: "#c8a77c",
  roadSurface: "#4b4846",
  roadMarking: "#e0cfa4",

  bastionFloor: "#a19d95",
  wallBase: "#5c5650",
  wallTop: "#d4cdbf",
  towerTop: "#e4decf",
  gateDoor: "#8a7a66",

  clearedGround: "#b39a7a",
  outpostFloor: "#a89c8a",
  landingPad: "#a19d95",
  hutRoof: "#aeb3b1",
  hutFront: "#878d8c",
  dish: "#d9d3c6",
  dishCenter: "#c0b9ab",
  dishTip: "#a8674a",

  hostile: "#f4c430",
  hostileSymbol: "#221a15",
} as const;

export interface RooftopColors {
  readonly roof: string;
  readonly front: string;
}

export const ROOFTOP_COLORS: readonly [RooftopColors, ...RooftopColors[]] = [
  { roof: "#c9c4b9", front: "#a09a8f" },
  { roof: "#bcb6aa", front: "#948e83" },
  { roof: "#c6b49d", front: "#9c8a74" },
  { roof: "#aeb3b1", front: "#878d8c" },
];

export const BOARD_COLORS = {
  ground: "#b59a77",
  highlight: "#ffffff",
  highlightLine: "#33261d",
} as const;

// Muted, because the hostiles and the enforcers have to be the strongest colors on the board.
export const DEAD_ZONE_COLORS = {
  scorchedGround: "#6f6350",
  char: "#54493b",
  crack: "#2e2820",
  glow: "#8fa352",
  symbol: "#a9b873",
} as const;

export const ENFORCER_COLORS = {
  outline: "#ffffff",
  edge: "#221a15",
  visor: "#ffffff",
  garrisonMark: "#ffffff",
} as const;
