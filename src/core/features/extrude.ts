import type { ExtrudeParams, ProfileRegion } from "../kernel/protocol";
import { ensureCounterClockwise, signedArea } from "../sketch/geometry";
import { canonicalRegionIds, type SketchRegion } from "../sketch/loops";
import type { PlaneFrame, ProfileLoop, ProfileSegment } from "../types";

export interface ExtrudeRegionSelection {
  /** Region ids actually used, in canvas/area order. */
  ids: string[];
  regions: SketchRegion[];
  /** True when no explicit selection survived and the largest material face won. */
  auto: boolean;
  /** True when some stored ids no longer exist on the current sketch. */
  stale: boolean;
}

/**
 * Resolve an extrude's stored region ids against the current sketch.
 *
 * Empty or stale selections fall back to the largest material face, never to a
 * void face: a thin frame around a huge hole is still a frame. Explicit void
 * ids are honored exactly like material ids.
 */
export function selectExtrudeRegions(
  all: readonly SketchRegion[],
  stored: readonly string[],
): ExtrudeRegionSelection {
  const wanted = new Set(canonicalRegionIds(all, stored));
  const valid = all.filter((region) => wanted.has(region.id));
  if (valid.length > 0) {
    return {
      ids: valid.map((region) => region.id),
      regions: valid,
      auto: false,
      stale: valid.length !== wanted.size,
    };
  }

  const fallback = all.find((region) => region.kind === "material") ?? all[0];
  return {
    ids: fallback ? [fallback.id] : [],
    regions: fallback ? [fallback] : [],
    auto: true,
    stale: stored.length > 0,
  };
}

/** Partition selected planar regions by shared boundary edges. Vertex contact
 * leaves separate solids. A selected hole and its surrounding region share
 * the same loop in the planar arrangement. */
export function extrudeOutputGroups(regions: readonly SketchRegion[]): number[][] {
  const parent = regions.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i]!;
    return i;
  };
  const boundaries = new Map<string | ProfileLoop, number>();
  for (const [i, region] of regions.entries()) {
    for (const edge of [region.outer, ...region.holes, ...(region.loop?.curves ?? [])]) {
      const other = boundaries.get(edge);
      if (other !== undefined) parent[root(i)] = root(other);
      else boundaries.set(edge, i);
    }
  }
  const groups = new Map<number, number[]>();
  regions.forEach((_, i) => {
    const key = root(i);
    const group = groups.get(key) ?? [];
    group.push(i);
    groups.set(key, group);
  });
  return [...groups.values()];
}

/** Turn selected sketch regions into kernel input. */
export function extrudeParams(
  regions: readonly SketchRegion[],
  height: number,
  options: {
    reverseHeight?: number;
    startOffset?: number;
    symmetric?: boolean;
    end?: "blind" | "throughAll";
    frame?: PlaneFrame;
  } = {},
): ExtrudeParams {
  // The kernel already extrudes a positive span from a signed plane offset.
  const reverse = options.reverseHeight ?? 0;
  const start = (options.startOffset ?? 0) - reverse;
  return {
    regions: regions.map(
      (region): ProfileRegion => ({
        outer: counterClockwiseLoop(region.outer),
        holes: region.holes.map(counterClockwiseLoop),
      }),
    ),
    height: height + reverse,
    ...(start && options.end !== "throughAll" ? { startOffset: start } : {}),
    ...(options.symmetric ? { symmetric: true } : {}),
    ...(options.end === "throughAll" ? { end: "throughAll" } : {}),
    ...(options.frame ? { frame: options.frame } : {}),
  };
}


export function counterClockwiseLoop(loop: ProfileLoop): ProfileLoop {
  if (loop.kind === "circle") return loop;
  if (loop.kind === "polygon") {
    return { kind: "polygon", points: ensureCounterClockwise(loop.points) };
  }
  if (signedArea(loop.points) >= 0) return loop;
  return {
    kind: "path",
    points: [...loop.points].reverse(),
    segments: loop.segments.map(reverseSegment),
  };
}

function reverseSegment(segment: ProfileSegment): ProfileSegment {
  return segment.kind === "line"
    ? { kind: "line", a: segment.b, b: segment.a }
    : {
        kind: "arc",
        center: segment.center,
        radius: segment.radius,
        start: segment.end,
        end: segment.start,
        mid: segment.mid,
      };
}
