import { rotateTile, type Rotation } from "@dust-law/engine/src/rotation.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { HostileSegment, Tile } from "@dust-law/engine/src/tile.js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TileDrawing } from "./tile-drawing.js";

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const SEED = 7;

const laidTiles = shapeCatalog.shapes.flatMap(({ id, tile }) =>
  ROTATIONS.map((rotation) => ({
    id,
    rotation,
    tile: rotateTile(tile, rotation),
  })),
);

function draw(tile: Tile, seed = SEED): string {
  return renderToStaticMarkup(createElement(TileDrawing, { tile, seed }));
}

function attributeValues(markup: string, name: string): string[] {
  return [...markup.matchAll(new RegExp(` ${name}="([^"]*)"`, "g"))].map(
    ([, value = ""]) => value,
  );
}

function indexesOf(segments: readonly unknown[]): number[] {
  return [...segments.keys()];
}

function segmentNames(tile: Tile): string[] {
  return [
    ...indexesOf(tile.bastionSegments).map(
      (index) => `bastion-${String(index)}`,
    ),
    ...indexesOf(tile.roadSegments).map((index) => `road-${String(index)}`),
    ...(tile.hasOutpost ? ["outpost"] : []),
  ];
}

function possibleHostiles(tile: Tile): HostileSegment[] {
  const segmentsByType = [
    { type: "bastion", segments: tile.bastionSegments },
    { type: "road", segments: tile.roadSegments },
    { type: "wasteland", segments: tile.wastelandSegments },
  ] as const;
  return segmentsByType.flatMap(({ type, segments }) =>
    indexesOf(segments).map((index) => ({ type, index })),
  );
}

function withEachHostile(tile: Tile): Tile[] {
  return possibleHostiles(tile).map((hostileSegment) => ({
    ...tile,
    hostileSegment,
  }));
}

describe.each(laidTiles)("the drawing of $id at $rotation°", ({ tile }) => {
  it("is one SVG group that has each of the tile's segments once", () => {
    const markup = draw(tile);

    // TD-123-1.
    expect(markup).toMatch(/^<g[\s>].*<\/g>$/s);
    // FR-123-3: the code draws every bastion segment, road segment and outpost on the tile.
    expect(attributeValues(markup, "data-segment").toSorted()).toEqual(
      segmentNames(tile).toSorted(),
    );
  });

  it("has a hostile only when the tile has one", () => {
    // FR-128.
    expect(attributeValues(draw(tile), "data-hostile")).toEqual([]);
    for (const hostileTile of withEachHostile(tile)) {
      // FR-128.
      expect(attributeValues(draw(hostileTile), "data-hostile")).toEqual([
        hostileTile.hostileSegment?.type,
      ]);
    }
  });

  it("shows which segment the hostile is in", () => {
    const drawings = withEachHostile(tile).map((hostileTile) =>
      draw(hostileTile),
    );

    // FR-128: a hostile is drawn in its own segment, so no two segments give the same drawing.
    expect(new Set(drawings).size).toBe(drawings.length);
  });

  it("is the same each time for the same tile and seed", () => {
    for (const drawnTile of [tile, ...withEachHostile(tile)]) {
      for (const seed of [0, 1, SEED]) {
        // FR-123-3: a drawing that changed each time it was drawn would move on the screen.
        expect(draw(drawnTile, seed)).toBe(draw(drawnTile, seed));
      }
    }
  });

  it("has no image and no animation", () => {
    for (const drawnTile of [tile, ...withEachHostile(tile)]) {
      const markup = draw(drawnTile);

      // FR-123-3, TD-123-1.
      expect(markup).not.toMatch(
        /<(image|feImage|img|picture|video|canvas|foreignObject|iframe|object|embed)\b/i,
      );
      // FR-123-3, TD-123-1: the drawing points only at its own parts, such as a clip path.
      expect(markup).not.toMatch(
        /href="(?!#)|url\((?!['"]?#|&quot;#|&#x27;#)/i,
      );
      // FR-123-3.
      expect(markup).not.toMatch(
        /<(animate|animateMotion|animateTransform|set)\b|@keyframes|\b(animation|transition)(-[a-z]+)?\s*[:=]/i,
      );
    }
  });
});

describe("the drawing of a turned tile", () => {
  it.each(
    laidTiles.flatMap(({ id, rotation, tile }) => {
      const turned = rotateTile(tile, 90);
      const looksTurned =
        JSON.stringify(Object.entries(turned.edges).toSorted()) !==
        JSON.stringify(Object.entries(tile.edges).toSorted());
      return looksTurned ? [{ id, rotation, tile, turned }] : [];
    }),
  )("changes when $id at $rotation° is turned 90° more", (laid) => {
    // FR-27: the drawing shows the tile's segments on the edges they were turned to.
    expect(draw(laid.turned)).not.toBe(draw(laid.tile));
  });
});
