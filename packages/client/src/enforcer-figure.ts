// Each path is drawn around 0, 0, the middle of the figure with its outline.

export const FIGURE_PATH =
  "M-9.6 8.6V6.6C-9.6 2.6 -7.4 0.6 -4.8 -0.2C-5.8 -1.4 -6.2 -2.9 -6.2 -4.6C-6.2 -8.3 -3.6 -10.8 0 -10.8C3.6 -10.8 6.2 -8.3 6.2 -4.6C6.2 -2.9 5.8 -1.4 4.8 -0.2C7.4 0.6 9.6 2.6 9.6 6.6V8.6Q9.6 10.8 7.4 10.8H-7.4Q-9.6 10.8 -9.6 8.6Z";
export const VISOR_PATH =
  "M-3.4 -5.8H3.4Q4.3 -5.8 4.3 -4.9V-4.2Q4.3 -3.3 3.4 -3.3H-3.4Q-4.3 -3.3 -4.3 -4.2V-4.9Q-4.3 -5.8 -3.4 -5.8Z";

// A five-pointed star that fills the room between the visor and the bottom of the figure.
export const GARRISON_MARK_PATH =
  "M0 -2.6L1.57 2.24H6.66L2.54 5.23L4.11 10.06L0 7.07L-4.11 10.06L-2.54 5.23L-6.66 2.24H-1.57Z";
export const GARRISON_MARK_LINE_WIDTH = 0.8;

export const OUTLINE_WIDTH = 1.9;
export const EDGE_WIDTH = 0.8;

// How far the figure reaches from its middle, to the dark edge at its bottom corners. It follows
// from FIGURE_PATH, OUTLINE_WIDTH and EDGE_WIDTH, so it has to change with them.
export const ENFORCER_REACH = 16.4;
