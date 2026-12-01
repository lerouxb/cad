import { expandLayouts } from "../core/sketch/layout";
import type { RevolveAxis } from "../core/doc/types";
import type { SketchRegion } from "../core/sketch/loops";
import type { Sketch } from "../core/sketch/types";
import type { PlaneFrame, ProfileLoop, Vec2, Vec3 } from "../core/types";

function sketchToWorld(frame: PlaneFrame | undefined, point: Vec2): Vec3 {
  if (!frame) return [point[0], point[1], 0];
  return [
    frame.origin[0] + point[0] * frame.xAxis[0] + point[1] * frame.yAxis[0],
    frame.origin[1] + point[0] * frame.xAxis[1] + point[1] * frame.yAxis[1],
    frame.origin[2] + point[0] * frame.xAxis[2] + point[1] * frame.yAxis[2],
  ];
}

function sketchDirectionToWorld(
  frame: PlaneFrame | undefined,
  direction: Vec2,
): Vec3 {
  if (!frame) return [direction[0], direction[1], 0];
  return [
    direction[0] * frame.xAxis[0] + direction[1] * frame.yAxis[0],
    direction[0] * frame.xAxis[1] + direction[1] * frame.yAxis[1],
    direction[0] * frame.xAxis[2] + direction[1] * frame.yAxis[2],
  ];
}

function normalize3(vector: Vec3): Vec3 {
  const length = Math.hypot(vector[0], vector[1], vector[2]) || 1;
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function rotateAboutAxis(
  point: Vec3,
  origin: Vec3,
  direction: Vec3,
  angle: number,
): Vec3 {
  const u = normalize3(direction);
  const v: Vec3 = [
    point[0] - origin[0],
    point[1] - origin[1],
    point[2] - origin[2],
  ];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const cross: Vec3 = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  return [
    origin[0] + v[0] * cos + cross[0] * sin + u[0] * dot * (1 - cos),
    origin[1] + v[1] * cos + cross[1] * sin + u[1] * dot * (1 - cos),
    origin[2] + v[2] * cos + cross[2] * sin + u[2] * dot * (1 - cos),
  ];
}

export function loopSample(loop: ProfileLoop): Vec2[] {
  if (loop.kind !== "circle") return loop.points;
  return Array.from({ length: 65 }, (_, index) => {
    const angle = (index / 64) * Math.PI * 2;
    return [
      loop.center[0] + Math.cos(angle) * loop.radius,
      loop.center[1] + Math.sin(angle) * loop.radius,
    ] as Vec2;
  });
}

/**
 * The end profile and angle arc for a partial revolve. The source profile is
 * rotated around the in-plane axis in world space; the arc sits in the plane
 * perpendicular to the axis at the profile's axial position.
 */
export function revolveEndPreview(
  regions: readonly SketchRegion[],
  axisLocal: { at: Vec2; direction: Vec2 },
  angle: number,
  direction: "ccw" | "cw",
  frame: PlaneFrame | undefined,
): {
  loops: Vec3[][];
  arc: Vec3[];
  handle: {
    center: Vec3;
    axis: Vec3;
    radius: number;
    startDirection: Vec3;
    angle: number;
    direction: "ccw" | "cw";
  };
} | null {
  if (!(angle > 0) || angle >= 360) return null;
  const origin = sketchToWorld(frame, axisLocal.at);
  const axis = normalize3(sketchDirectionToWorld(frame, axisLocal.direction));
  const sweep = (angle * Math.PI) / 180 * (direction === "cw" ? -1 : 1);
  const loops: Vec3[][] = [];
  const worldPoints: Vec3[] = [];
  for (const region of regions) {
    for (const loop of [region.outer, ...region.holes]) {
      const world = loopSample(loop).map((point) =>
        sketchToWorld(frame, point),
      );
      worldPoints.push(...world);
      loops.push(world.map((point) => rotateAboutAxis(point, origin, axis, sweep)));
    }
  }
  if (worldPoints.length === 0) return null;
  const centroid: Vec3 = [
    worldPoints.reduce((sum, point) => sum + point[0], 0) / worldPoints.length,
    worldPoints.reduce((sum, point) => sum + point[1], 0) / worldPoints.length,
    worldPoints.reduce((sum, point) => sum + point[2], 0) / worldPoints.length,
  ];
  const along =
    (centroid[0] - origin[0]) * axis[0] +
    (centroid[1] - origin[1]) * axis[1] +
    (centroid[2] - origin[2]) * axis[2];
  const center: Vec3 = [
    origin[0] + axis[0] * along,
    origin[1] + axis[1] * along,
    origin[2] + axis[2] * along,
  ];
  let radius = 0;
  let start: Vec3 = [center[0] + 1, center[1], center[2]];
  for (const point of worldPoints) {
    const offset: Vec3 = [
      point[0] - center[0],
      point[1] - center[1],
      point[2] - center[2],
    ];
    const projected: Vec3 = [
      offset[0] - axis[0] * (offset[0] * axis[0] + offset[1] * axis[1] + offset[2] * axis[2]),
      offset[1] - axis[1] * (offset[0] * axis[0] + offset[1] * axis[1] + offset[2] * axis[2]),
      offset[2] - axis[2] * (offset[0] * axis[0] + offset[1] * axis[1] + offset[2] * axis[2]),
    ];
    const length = Math.hypot(projected[0], projected[1], projected[2]);
    if (length > radius) {
      radius = length;
      start = [center[0] + projected[0], center[1] + projected[1], center[2] + projected[2]];
    }
  }
  radius = Math.max(6, radius * 1.2);
  const startDirection = normalize3([
    start[0] - center[0],
    start[1] - center[1],
    start[2] - center[2],
  ]);
  const arc: Vec3[] = [];
  const steps = 48;
  for (let index = 0; index <= steps; index += 1) {
    const point: Vec3 = [
      center[0] + startDirection[0] * radius,
      center[1] + startDirection[1] * radius,
      center[2] + startDirection[2] * radius,
    ];
    arc.push(rotateAboutAxis(point, center, axis, (sweep * index) / steps));
  }
  return {
    loops,
    arc,
    handle: {
      center,
      axis,
      radius,
      startDirection,
      angle,
      direction,
    },
  };
}

export function resolveRevolveAxis(
  sketch: Sketch,
  axis: RevolveAxis,
): { at: [number, number]; direction: [number, number] } | null {
  if (axis.kind === "reference") {
    return {
      at: [0, 0],
      direction: axis.axis === "x" ? [1, 0] : [0, 1],
    };
  }
  sketch = expandLayouts(sketch).sketch;
  const curve = sketch.curves.find(
    (candidate) => candidate.id === axis.curveId && candidate.type === "line",
  );
  if (!curve || curve.type !== "line") return null;
  const a = sketch.points.find((point) => point.id === curve.a);
  const b = sketch.points.find((point) => point.id === curve.b);
  if (!a || !b) return null;
  return {
    at: [a.x, a.y],
    direction: [b.x - a.x, b.y - a.y],
  };
}
