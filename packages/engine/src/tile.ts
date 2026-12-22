export type Edge = "north" | "east" | "south" | "west";

export type EdgeType = "bastion" | "road" | "wasteland" | "outpost";

export type BorderPosition =
  "NW" | "NE" | "EN" | "ES" | "SE" | "SW" | "WS" | "WN";

export interface BastionSegment {
  readonly id: string;
  readonly edges: readonly Edge[];
}

export type RoadSegmentEnd =
  | { readonly type: "junction" }
  | { readonly type: "gate"; readonly bastionSegmentId: string };

export interface RoadSegment {
  readonly edges: readonly Edge[];
  // Set only on a road segment that touches one edge, since that one ends inside the tile (FR-25).
  readonly endsAt?: RoadSegmentEnd;
}

export interface WastelandSegment {
  readonly borderPositions: readonly BorderPosition[];
  readonly borderedBastionSegmentIds: readonly string[];
}

export type HostileSegmentType = "bastion" | "road" | "wasteland";

// The hostile's kind isn't recorded, because the type of the segment it sits in gives the kind.
export interface HostileSegment {
  readonly type: HostileSegmentType;
  // The segment's place, from 0, in the tile's list of segments of that type.
  readonly index: number;
}

export interface Tile {
  readonly edges: Readonly<Record<Edge, EdgeType>>;
  readonly bastionSegments: readonly BastionSegment[];
  readonly roadSegments: readonly RoadSegment[];
  readonly wastelandSegments: readonly WastelandSegment[];
  // An outpost tile's one outpost segment is recorded only by this flag, in no list of segments.
  readonly hasOutpost: boolean;
  // Meets FR-26. Left out when the tile has no hostile.
  readonly hostileSegment?: HostileSegment;
}
