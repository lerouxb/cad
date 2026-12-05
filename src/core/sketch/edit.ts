import type { Sketch } from "./types";

/**
 * Pure structural edits that are not about creating geometry.
 *
 * Deletion has to keep the model coherent: constraints must never point at
 * geometry that no longer exists, and points that only existed to define a
 * deleted curve should disappear with it. Shared endpoints survive because
 * another curve still uses them.
 */
export function deleteEntities(sketch: Sketch, ids: readonly string[]): Sketch {
  if (ids.length === 0) return sketch;

  const curveIds = new Set(sketch.curves.map((curve) => curve.id));
  const pointIds = new Set(sketch.points.map((point) => point.id));
  const selectedCurves = new Set(ids.filter((id) => curveIds.has(id)));
  const selectedPoints = new Set(ids.filter((id) => pointIds.has(id)));
  if (selectedCurves.size === 0 && selectedPoints.size === 0) return sketch;

  // Deleting a point deletes every curve that depends on it: a line endpoint or
  // a circle centre. That is what makes deleting a corner also remove its edges.
  const doomedCurves = new Set(selectedCurves);
  for (const curve of sketch.curves) {
    if (curve.type === "line") {
      if (selectedPoints.has(curve.a) || selectedPoints.has(curve.b)) {
        doomedCurves.add(curve.id);
      }
    } else if (curve.type === "circle") {
      if (selectedPoints.has(curve.center)) doomedCurves.add(curve.id);
    } else {
      if (
        selectedPoints.has(curve.center) ||
        selectedPoints.has(curve.start) ||
        selectedPoints.has(curve.end)
      ) {
        doomedCurves.add(curve.id);
      }
    }
  }

  const curves = sketch.curves.filter((curve) => !doomedCurves.has(curve.id));

  const usedPoints = new Set<string>();
  for (const curve of curves) {
    if (curve.type === "line") {
      usedPoints.add(curve.a);
      usedPoints.add(curve.b);
    } else if (curve.type === "circle") {
      usedPoints.add(curve.center);
    } else {
      usedPoints.add(curve.center);
      usedPoints.add(curve.start);
      usedPoints.add(curve.end);
    }
  }

  // Fixed points are reference geometry (the sketch origin, projected edges)
  // and standalone points are intentional user geometry: both stay even when no
  // curve uses them. Everything else survives only if a remaining curve does.
  const points = sketch.points.filter((point) => {
    if (selectedPoints.has(point.id)) return false;
    return (
      point.fixed === true || point.standalone === true || usedPoints.has(point.id)
    );
  });
  const keptPoints = new Set([
    ...points.map((point) => point.id),
    ...(sketch.references?.points.map((point) => point.id) ?? []),
  ]);

  const constraints = sketch.constraints.filter((constraint) => {
    switch (constraint.type) {
      case "coincident":
        return keptPoints.has(constraint.a) && keptPoints.has(constraint.b);
      case "horizontal":
      case "vertical":
        return "line" in constraint ? !doomedCurves.has(constraint.line) : keptPoints.has(constraint.a) && keptPoints.has(constraint.b);
      case "parallel":
      case "perpendicular":
      case "collinear":
      case "equal":
        return !doomedCurves.has(constraint.a) && !doomedCurves.has(constraint.b);
      case "distance":
        return keptPoints.has(constraint.a) && keptPoints.has(constraint.b);
      case "diameter":
        return !doomedCurves.has(constraint.circle);
      case "pointOnCircle":
        return (
          keptPoints.has(constraint.point) && !doomedCurves.has(constraint.circle)
        );
      case "pointOnLine":
        return keptPoints.has(constraint.point) && !doomedCurves.has(constraint.line);
      case "pointLineDistance":
        return keptPoints.has(constraint.point) && !doomedCurves.has(constraint.line);
      case "angle":
        return !doomedCurves.has(constraint.a) && !doomedCurves.has(constraint.b);
      case "tangent":
        return !doomedCurves.has(constraint.a) && !doomedCurves.has(constraint.b);
      case "symmetric":
        return (
          keptPoints.has(constraint.a) &&
          keptPoints.has(constraint.b) &&
          !doomedCurves.has(constraint.about)
        );
      case "fix":
        return keptPoints.has(constraint.point);
      case "midpoint":
        return keptPoints.has(constraint.point) && !doomedCurves.has(constraint.line);
    }
  });

  if (
    points.length === sketch.points.length &&
    curves.length === sketch.curves.length &&
    constraints.length === sketch.constraints.length
  ) {
    return sketch;
  }

  return { ...sketch, points, curves, constraints };
}

/**
 * Remove points and constraints that no longer refer to surviving geometry.
 * Unlike `deleteEntities`, this does not start from a selection: it is the
 * cleanup step after an edit (such as trim) has already replaced the curves.
 */
export function pruneSketch(sketch: Sketch): Sketch {
  const usedPoints = new Set<string>();
  for (const curve of sketch.curves) {
    if (curve.type === "line") {
      usedPoints.add(curve.a);
      usedPoints.add(curve.b);
    } else if (curve.type === "circle") {
      usedPoints.add(curve.center);
    } else {
      usedPoints.add(curve.center);
      usedPoints.add(curve.start);
      usedPoints.add(curve.end);
    }
  }

  const points = sketch.points.filter(
    (point) =>
      point.fixed === true || point.standalone === true || usedPoints.has(point.id),
  );
  const pointIds = new Set([
    ...points.map((point) => point.id),
    ...(sketch.references?.points.map((point) => point.id) ?? []),
  ]);
  const curveIds = new Set([
    ...sketch.curves.map((curve) => curve.id),
    ...(sketch.references?.lines.map((line) => line.id) ?? []),
  ]);
  const constraints = sketch.constraints.filter((constraint) => {
    switch (constraint.type) {
      case "coincident":
        return pointIds.has(constraint.a) && pointIds.has(constraint.b);
      case "horizontal":
      case "vertical":
        return "line" in constraint ? curveIds.has(constraint.line) : pointIds.has(constraint.a) && pointIds.has(constraint.b);
      case "parallel":
      case "perpendicular":
      case "collinear":
      case "equal":
        return curveIds.has(constraint.a) && curveIds.has(constraint.b);
      case "distance":
        return pointIds.has(constraint.a) && pointIds.has(constraint.b);
      case "diameter":
        return curveIds.has(constraint.circle);
      case "pointOnCircle":
        return pointIds.has(constraint.point) && curveIds.has(constraint.circle);
      case "pointOnLine":
        return pointIds.has(constraint.point) && curveIds.has(constraint.line);
      case "pointLineDistance":
        return pointIds.has(constraint.point) && curveIds.has(constraint.line);
      case "angle":
        return curveIds.has(constraint.a) && curveIds.has(constraint.b);
      case "tangent":
        return curveIds.has(constraint.a) && curveIds.has(constraint.b);
      case "symmetric":
        return (
          pointIds.has(constraint.a) &&
          pointIds.has(constraint.b) &&
          curveIds.has(constraint.about)
        );
      case "fix":
        return pointIds.has(constraint.point);
      case "midpoint":
        return pointIds.has(constraint.point) && curveIds.has(constraint.line);
    }
  });

  if (
    points.length === sketch.points.length &&
    constraints.length === sketch.constraints.length
  ) {
    return sketch;
  }
  return { ...sketch, points, constraints };
}

export function isSketchEntity(sketch: Sketch, id: string): boolean {
  return (
    sketch.curves.some((curve) => curve.id === id) || sketch.points.some((point) => point.id === id)
  );
}
