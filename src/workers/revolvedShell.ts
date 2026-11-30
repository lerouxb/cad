import type { OcctKernel, ShapeHandle } from "occt-wasm";
import type { GeometricHint } from "brepjs";
import type { RevolveParams } from "../core/kernel/protocol";
import type { ProfileSegment, Vec2, Vec3 } from "../core/types";

const tolerance = 1e-6;

/**
 * Offset a turned body's exact meridian when the 3D shell builder cannot
 * intersect its collars or pole. A complete planar disk opens one end. The
 * edge on the rotation axis is a sketch closure, never a wall to offset.
 */
export function revolvedCavity(
  kernel: OcctKernel,
  params: RevolveParams,
  opening: GeometricHint,
  thickness: number,
): ShapeHandle | undefined {
  const { centroid, area, normal } = opening;
  const region = params.regions[0];
  if (
    params.angle !== 360 ||
    params.regions.length !== 1 ||
    !region ||
    region.holes.length ||
    region.outer.kind === "circle" ||
    opening.surfaceType !== "PLANE" ||
    !centroid ||
    !normal ||
    !area
  )
    return;
  const loop = region.outer;
  const segments: ProfileSegment[] =
    loop.kind === "path"
      ? loop.segments
      : loop.points.map((a, i) => ({
          kind: "line",
          a,
          b: loop.points[(i + 1) % loop.points.length]!,
        }));
  const { at, direction } = params.axis;
  const { frame } = params;
  function world([u, v]: Vec2, vector = false): Vec3 {
    if (!frame) return [u, v, 0];
    const coord = (i: 0 | 1 | 2) =>
      (vector ? 0 : frame.origin[i]) + u * frame.xAxis[i] + v * frame.yAxis[i];
    return [coord(0), coord(1), coord(2)];
  }
  const axis = world(direction, true);
  const alignment = axis.reduce((sum, d, i) => sum + d * normal[i]!, 0) / Math.hypot(...axis);
  if (Math.abs(alignment) < 1 - tolerance) return;
  const onAxis = ([x, y]: Vec2) =>
    Math.abs((x - at[0]) * direction[1] - (y - at[1]) * direction[0]) <=
    tolerance * Math.hypot(...direction);
  const axisIndex = segments.findIndex((s) => s.kind === "line" && onAxis(s.a) && onAxis(s.b));
  if (axisIndex < 0) return;
  // Walk the boundary from pole to pole, omitting the axis closure.
  const contour = [...segments.slice(axisIndex + 1), ...segments.slice(0, axisIndex)];
  if (contour.length < 2) return;
  const capIndex = [0, contour.length - 1].find((i) => {
    const s = contour[i]!;
    if (s.kind !== "line") return false;
    const pole = i === 0 ? s.a : s.b;
    const rim = i === 0 ? s.b : s.a;
    const centre = world(pole);
    const radius = Math.hypot(rim[0] - pole[0], rim[1] - pole[1]);
    return (
      Math.hypot(...centre.map((v, j) => v - centroid[j]!)) < tolerance &&
      Math.abs(Math.PI * radius * radius - area) < tolerance * Math.max(1, area)
    );
  });
  if (capIndex === undefined) return;
  const capFirst = capIndex === 0;
  contour.splice(capIndex, 1);
  const rimIndex = capFirst ? 0 : contour.length - 1;
  const wall = contour[rimIndex]!;
  if (wall.kind !== "line") return;
  // Continue the wall past the opening so the offset meets the cap plane
  // cleanly, even for a tapered foot. Round joins still follow the collars.
  const rim = capFirst ? wall.a : wall.b;
  const next = capFirst ? wall.b : wall.a;
  const dx = rim[0] - next[0];
  const dy = rim[1] - next[1];
  const length = Math.hypot(dx, dy);
  const axialFraction = Math.abs(dx * direction[0] + dy * direction[1]) / (length * Math.hypot(...direction));
  if (axialFraction < tolerance) return;
  const extension = (thickness + tolerance) / (axialFraction * length);
  const beyond: Vec2 = [rim[0] + extension * dx, rim[1] + extension * dy];
  contour[rimIndex] = capFirst ? { ...wall, a: beyond } : { ...wall, b: beyond };

  const owned: ShapeHandle[] = [];
  function track(h: ShapeHandle) {
    owned.push(h);
    return h;
  }
  function point(p: Vec2, vector = false) {
    const [x, y, z] = world(p, vector);
    return { x, y, z };
  }
  function wire(path: ProfileSegment[]) {
    const edges = path.map((segment) => {
      if (segment.kind === "line")
        return track(kernel.makeLineEdge(point(segment.a), point(segment.b)));
      return track(
        kernel.makeArcEdge(point(segment.start), point(segment.mid), point(segment.end)),
      );
    });
    return track(kernel.makeWire(edges));
  }
  try {
    const section = track(kernel.makeFace(wire(segments)));
    const band = track(kernel.offsetWire2D(wire(contour), thickness));
    const wallSection = track(kernel.makeFace(band));
    const core = track(kernel.cut(section, wallSection));
    const faces = kernel.getSubShapes(core, "face").map(track);
    if (faces.length !== 1)
      throw new Error("The thickness leaves no single connected cavity at this opening.");
    const turned = track(
      kernel.revolve(
        faces[0]!,
        { point: point(at), direction: point(direction, true) },
        2 * Math.PI,
      ),
    );
    // Reconcile the p-curves at the pole before intersecting later cutters.
    return kernel.fixShape(turned);
  } finally {
    for (const handle of owned.reverse()) kernel.release(handle);
  }
}
