---
status: retired
retired: 2026-12-23
issues: [63, 65, 66, 67, 79]
---

# The look of the tiles

A blueprint, written to build from before the code exists. Once the code is built, it's retired,
and the status above says so.

This is how each tile is drawn in code (TD-10, FR-92), and how the board shows where a tile can be
laid. Building the code that draws tiles and the code that draws the board retires this blueprint.

`tile-look.png`, in this folder, shows the look: every shape in its reference orientation, in the
shape catalog's sequence, then a board, then one tile with each kind of hostile. The drawing code
matches the picture's look, not its exact scatter of rocks and rooftops.

`tile-look-enforcers.png`, also in this folder, shows the same tiles with enforcers on them, in eight
player colors. Drawing enforcers isn't part of this blueprint. The white outline with a dark edge is
what makes them stand out on every kind of ground. The helmeted figure is only a stand-in for their
shape.

The tiles are quiet on purpose: pale sand, plain rooftops and soft shadows. The strongest colors on
the board are then the yellow of the hostiles and the player colors of the enforcers.

## Coordinates

- A tile is drawn in a square of 100 by 100 units, with 0, 0 at its top-left corner. Every number
  below is in these units.
- Each outline below is given in one orientation. For any other, turn the outline's points, not the
  finished drawing. Shadows then fall down and to the right on every tile, whichever way round it
  was laid.
- Clip each tile to its square, so no wall or shadow covers the next tile.

## Layers

Draw these from the bottom up. "Shadow" is `#3a2c22`, at the opacity given.

| Layer | How it's drawn |
|---|---|
| Sand | The whole square, `#d9bd96` |
| Dunes, rocks and scrub | See "Scatter" |
| Road shoulder | Along each road segment, 15 wide, `#c8a77c` |
| Bastion floor | Each bastion segment's outline, filled `#a19d95` |
| Road surface | Along each road segment, 10.5 wide, `#4b4846` |
| Road center line | Along each road segment, 1.1 wide, `#e0cfa4`, dashed 5 on and 4 off |
| Junction | A circle at 50, 50, radius 10, `#4b4846`. On it, a circle of radius 5, filled `#d9bd96`, with a 1 wide line in `#e0cfa4` |
| Rooftops | See "Scatter" |
| Bastion wall | Along each wall: a shadow 7 wide at 0.4, moved by 1.6, 2.2. Then a line 6.4 wide, `#5c5650`. Then a line 3.6 wide, `#d4cdbf` |
| Wall towers | See "Bastions" |
| Gates | See "Roads" |
| Outpost | See "The outpost" |
| Hostile | See "Hostiles" |
| Tile border | A line 0.8 wide just inside the square, in the shadow color at 0.35 |

## Bastions

A bastion segment's outline depends on which edges it covers. The curved part of the outline is its
wall. The straight parts lie on the tile's edges, and have no wall.

| Edges covered | Outline, as an SVG path | Wall |
|---|---|---|
| north | `M0 0C28 36 72 36 100 0Z` | The curve |
| north, on a tile with another bastion segment on an adjacent edge | `M0 0C30 25 70 25 100 0Z` | The curve |
| north, east | `M0 0C37 29 71 63 100 100L100 0Z` | The curve |
| north, east, west | `M0 100C28 64 72 64 100 100L100 0L0 0Z` | The curve |
| north, south | `M100 0C64 28 64 72 100 100L0 100C36 72 36 28 0 0Z` | Both curves |
| all four | The whole square | None |

Each wall has three towers, at 18%, 50% and 82% of its length. Leave out a tower less than 12 from a
gate. A tower is a square of 9, `#5c5650`, centered on the wall. On it is a lighter top of 6.6 by 6,
`#e4decf`, 1.2 in and 1 down. Its shadow is the size of the tower, at 0.4, moved by 1.5, 2.5.

## Roads

A road segment starts at the middle of an edge, such as 50, 0 for north.

- **Two opposite edges:** a straight line.
- **Two adjacent edges:** a quadratic curve whose control point is 50, 50.
- **Ends at a junction:** a straight line to 50, 50.
- **Ends at a gate:** a straight line toward 50, 50 that stops where it meets the wall of the bastion
  segment it ends at.

A gate sits where the road meets the wall, turned to lie along the wall there. It's drawn from its
center, with x along the wall:

| Part | x, y, width, height | Color |
|---|---|---|
| Opening | -6, -4, 12, 8 | `#4b4846` |
| Door | -5.2, -1.4, 10.4, 2.8 | `#8a7a66` |
| Two gate towers | -12, -5.5, 7, 11 and 5, -5.5, 7, 11 | `#5c5650` |
| Their tops | -10.8, -4.3, 4.6, 8.6 and 6.2, -4.3, 4.6, 8.6 | `#e4decf` |

## The outpost

The outpost fills its tile, so a road that ends at it meets its fence at the shared edge.

| Part | How it's drawn |
|---|---|
| Cleared ground | The octagon `M30 0L70 0L100 30L100 70L70 100L30 100L0 70L0 30Z`, `#b39a7a` |
| Fence | The octagon `M32 6L68 6L94 32L94 68L68 94L32 94L6 68L6 32Z`: a shadow line 3.4 wide at 0.35, moved by 1.2, 1.8. Then filled `#a89c8a`, with a line 3 wide, `#5c5650`. Then a line 1 wide, `#e4decf`, dashed 2 on and 4 off |
| Landing pad | A shadow circle at 53, 54, radius 24, at 0.33. Then a circle at 50, 50, radius 24, `#a19d95`, with a line 2 wide, `#5c5650`. Then a ring of radius 19, 1.2 wide, `#e0cfa4` |
| Three huts | With top-left corners at 17, 36 and 70, 69 and 68, 17: a shadow of 13 by 12 at 0.4, moved by 2, 2. A front of 13 by 4, 8 down, `#878d8c`. A roof of 13 by 9, `#aeb3b1`, with a line 0.7 wide, `#878d8c`, 1.3 inside it |
| Dish | A shadow circle at 52.5, 53, radius 12, at 0.4. A circle at 50, 50, radius 12, `#d9d3c6`, with a line 1.6 wide, `#5c5650`. A line from 50, 50 to 58.4, 41.6, 2 wide, `#5c5650`. A circle at 50, 50, radius 7, `#c0b9ab`. A circle at 58.4, 41.6, radius 2.6, `#a8674a`, with a line 1 wide, `#5c5650` |

## Hostiles

A hostile is a yellow diamond with a dark symbol. It's drawn from its center:

- A shadow of the diamond at 0.45, moved by 2, 2.6.
- The diamond `M0 -16L16 0L0 16L-16 0Z`, `#f4c430`, with a line 2.2 wide, `#221a15`, and round corners.
- The symbol, drawn at 0.92 of its size, in `#221a15`, with its cut-outs in `#f4c430`.

| Hostile | Symbol | Cut-outs |
|---|---|---|
| Gang stronghold | `M-7 6L-7 -3L-4.5 -1L-4.5 -6L-1.5 -3L0 -8L1.5 -3L4.5 -6L4.5 -1L7 -3L7 6Z` | `M-2 6L-2 2.5L2 2.5L2 6Z` |
| Raider camp | `M-8 6L-2.5 -5L3 6Z` and `M1 6L4.5 -1L8 6Z` | `M-4 6L-2.5 2L-1 6Z` |
| Mutant warren | `M-8 5.5C-8 -8 8 -8 8 5.5Z` | Circles of radius 1.6 at -2.8, 0.5 and 2.8, 0.5 |

A raider camp sits halfway along its road segment. A gang stronghold or a mutant warren sits inside
its own segment, as far as it can from the tile's edges, the walls and the roads, so it's clear
which segment it belongs to. On a tile with two bastion segments or several wasteland segments, that
means the hostile's own segment, not only the right kind of ground.

A narrow segment can't hold the whole diamond, such as the ground between a wall and a road. There,
draw the diamond smaller, but never less than 60% of its size, and let it overlap a wall or a road.

## Scatter

Rocks and rooftops are scattered at random, but a tile has to look the same each time it's drawn. So
the drawing code takes a seed for each tile, and works out the scatter from the seed alone. The
engine's random number generator isn't used, since the scatter isn't part of the game (TR-2).

Pick random points, and drop each one that breaks a distance below. Every distance is to the item's
center. Nothing is scattered on an outpost tile, or within 20 of a hostile.

| Item | How many at most | Where | From a wall | From a road's center | From each other |
|---|---|---|---|---|---|
| Dune | 4 | Sand | 13 | 15 | 22 |
| Rock or scrub | 6 | Sand | 7 | 10.5 | 12 |
| Rooftop | 16 | Bastion floor | 11 | 12 | 15 |

- **Dune:** a low arc 16 to 28 wide and about 4 high. It's a line 1 wide, `#e6cfab`, over a thin
  crescent, `#c8a77c`.
- **Rock:** about two in three of the rocks and scrub. An uneven five-sided stone 3 to 7 wide,
  `#b1916c`, with a lighter top, `#cbae88`, and a shadow at 0.35.
- **Scrub:** the rest. Three short lines that fan up from one point, 1.3 wide, `#a39a6b`.
- **Rooftop:** a flat roof, 8 to 12.5 wide and 7 to 10.5 deep, over a front wall 2 to 4.5 high. A line
  0.7 wide, in the front's color, runs 1.3 inside the roof's edge. About half have a small square
  vent. The shadow is at 0.24. Draw rooftops from the top of the tile down, so each one overlaps the
  ones behind it.

Each rooftop has one of these color pairs, picked at random:

| Roof | Front |
|---|---|
| `#c9c4b9` | `#a09a8f` |
| `#bcb6aa` | `#948e83` |
| `#c6b49d` | `#9c8a74` |
| `#aeb3b1` | `#878d8c` |

## The board

- The board behind the tiles is `#b59a77`.
- A highlighted space (FR-97) is filled white at 0.45, with a line 3 wide, `#33261d`, dashed 8 on and 6
  off, just inside its square.

## Retiring this blueprint

- Put the colors in one place in the client's drawing code. A comment there says why the tiles are
  quiet: the hostiles and the enforcers have to be the strongest colors on the board.
- Put each outline and size in the code that draws it.
- Archive this doc with its date. Both pictures stay in the folder with it.
