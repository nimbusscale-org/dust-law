import { surroundingSpaces, tileAt } from "./board.js";
import type { Board, Space } from "./board.js";
import { countTiles, featureOf, laidSegmentKey } from "./feature.js";
import type { Feature, LaidSegment } from "./feature.js";
import { isFeatureFinished } from "./finish.js";

const POINTS_PER_BASTION_TILE = 2;
const POINTS_PER_ROAD_TILE = 1;
const POINTS_PER_OUTPOST_TILE = 1;
const POINTS_PER_BORDERED_BASTION = 3;

export function borderedBastionSegments(
  board: Board,
  { space, index }: LaidSegment,
): readonly LaidSegment[] {
  const tile = tileAt(board, space);
  const borderedIds =
    tile?.wastelandSegments[index]?.borderedBastionSegmentIds ?? [];
  const bordered: LaidSegment[] = [];
  tile?.bastionSegments.forEach(({ id }, bastionIndex) => {
    if (borderedIds.includes(id)) {
      bordered.push({ space, type: "bastion", index: bastionIndex });
    }
  });
  return bordered;
}

// Meets FR-90.
function countBorderedFinishedBastions(
  board: Board,
  wasteland: Feature,
): number {
  const visitedSegmentKeys = new Set<string>();
  let count = 0;
  for (const wastelandSegment of wasteland.segments) {
    for (const segment of borderedBastionSegments(board, wastelandSegment)) {
      if (visitedSegmentKeys.has(laidSegmentKey(segment))) {
        continue;
      }
      const bastion = featureOf(board, segment);
      if (bastion === undefined) {
        continue;
      }
      for (const bastionSegment of bastion.segments) {
        visitedSegmentKeys.add(laidSegmentKey(bastionSegment));
      }
      if (isFeatureFinished(board, bastion)) {
        count += 1;
      }
    }
  }
  return count;
}

// Meets FR-61 for bastions, roads and wastelands. It gives an unfinished bastion or road points
// too, so a caller that needs a finished one has to check that itself.
export function countFeaturePoints(board: Board, feature: Feature): number {
  switch (feature.type) {
    case "bastion":
      return POINTS_PER_BASTION_TILE * countTiles(feature);
    case "road":
      return POINTS_PER_ROAD_TILE * countTiles(feature);
    case "wasteland":
      return (
        POINTS_PER_BORDERED_BASTION *
        countBorderedFinishedBastions(board, feature)
      );
  }
}

// Meets FR-61 for outposts. The space has to hold a finished outpost, and this doesn't check that.
export function countOutpostPoints(board: Board, space: Space): number {
  const tilesWithNoBastion = [space, ...surroundingSpaces(space)].filter(
    (candidate) => tileAt(board, candidate)?.bastionSegments.length === 0,
  );
  return POINTS_PER_OUTPOST_TILE * tilesWithNoBastion.length;
}
