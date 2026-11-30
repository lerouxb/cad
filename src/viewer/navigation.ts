import * as THREE from "three";
import type { WorldPlane } from "../core/doc/types";

export type OrbitMode = "upright" | "free";
export type Projection = "perspective" | "orthographic";
export interface ViewGuides {
  origin: boolean;
  planes: boolean;
  surface: "none" | "grid" | "checks";
  plane: WorldPlane;
}
export const defaultGuides: ViewGuides = {
  origin: false,
  planes: false,
  surface: "none",
  plane: "XY",
};
export const worldZ = new THREE.Vector3(0, 0, 1);
const y = new THREE.Vector3(0, 1, 0);
const x = new THREE.Vector3(1, 0, 0);
export const cubeFaces = [
  { name: "Top", plane: "XY", normal: worldZ, up: y },
  { name: "Bottom", plane: "XY", normal: worldZ.clone().negate(), up: y.clone().negate() },
  { name: "Front", plane: "XZ", normal: y.clone().negate(), up: worldZ },
  { name: "Back", plane: "XZ", normal: y, up: worldZ },
  { name: "Right", plane: "YZ", normal: x, up: worldZ },
  { name: "Left", plane: "YZ", normal: x.clone().negate(), up: worldZ },
] as const;
export type CubeFace = (typeof cubeFaces)[number];

interface Point {
  x: number;
  y: number;
}
function ball(p: Point, rect: DOMRect) {
  const radius = 0.44 * Math.min(rect.width, rect.height);
  const u = (p.x - rect.left - rect.width / 2) / radius;
  const v = (rect.top + rect.height / 2 - p.y) / radius;
  return new THREE.Vector3(u, v, Math.sqrt(Math.max(0, 1 - u * u - v * v))).normalize();
}

export function orbitRotation(
  pose: THREE.Quaternion,
  mode: OrbitMode,
  from: Point,
  to: Point,
  rect: DOMRect,
  speed: number,
) {
  if (mode === "free") {
    const a = ball(from, rect).applyQuaternion(pose);
    const b = ball(to, rect).applyQuaternion(pose);
    return new THREE.Quaternion().setFromUnitVectors(b, a).multiply(pose);
  }
  // Carry the horizontal axis through either pole. Rebuilding the frame from
  // world up there would discard the heading or flip it by 180 degrees.
  const angle = speed / rect.height;
  const yaw = new THREE.Quaternion().setFromAxisAngle(worldZ, -(to.x - from.x) * angle);
  const pitch = new THREE.Quaternion().setFromAxisAngle(x, -(to.y - from.y) * angle);
  return yaw.multiply(pose).multiply(pitch).normalize();
}

export function makeGuides(settings: ViewGuides, night: boolean): THREE.Object3D[] {
  const result: THREE.Object3D[] = [];
  const ink = night ? 0xd3d0bd : 0x57554d;
  const axes: Record<WorldPlane, [THREE.Vector3, THREE.Vector3]> = {
    XY: [x, y],
    XZ: [x, worldZ],
    YZ: [y, worldZ],
  };
  function segments(points: THREE.Vector3[], opacity: number) {
    result.push(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity, depthWrite: false }),
      ),
    );
  }
  function label(text: string, at: THREE.Vector3) {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 32;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.fillStyle = night ? "#d3d0bd" : "#57554d";
    context.font = "24px monospace";
    context.fillText(text, 2, 24);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map, depthWrite: false, toneMapped: false }),
    );
    sprite.position.copy(at);
    sprite.center.set(0, 0.4);
    sprite.scale.set(6, 3, 1);
    result.push(sprite);
  }
  if (settings.origin) {
    const zero = new THREE.Vector3();
    for (const [i, axis] of [x, y, worldZ].entries()) {
      const end = axis.clone().multiplyScalar(18);
      segments([zero, end], 0.8);
      label(["X", "Y", "Z"][i]!, end);
    }
  }
  if (settings.planes) {
    for (const [name, [a, b]] of Object.entries(axes)) {
      const zero = new THREE.Vector3(),
        u = a.clone().multiplyScalar(40),
        v = b.clone().multiplyScalar(40),
        corner = u.clone().add(v);
      segments([zero, u, u, corner, corner, v, v, zero], 0.5);
      label(name, corner);
    }
  }
  const [u, v] = axes[settings.plane];
  const point = (i: number, j: number) => u.clone().multiplyScalar(i).addScaledVector(v, j);
  if (settings.surface === "grid") {
    const points: THREE.Vector3[] = [];
    for (let i = -100; i <= 100; i += 10)
      points.push(point(i, -100), point(i, 100), point(-100, i), point(100, i));
    segments(points, 0.18);
  } else if (settings.surface === "checks") {
    const points: THREE.Vector3[] = [];
    for (let i = -10; i < 10; i++)
      for (let j = -10; j < 10; j++) {
        if ((i + j) % 2) continue;
        const a = point(i * 10, j * 10),
          b = point(i * 10 + 10, j * 10),
          c = point(i * 10 + 10, j * 10 + 10),
          d = point(i * 10, j * 10 + 10);
        points.push(a, b, c, a, c, d);
      }
    result.push(
      new THREE.Mesh(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.MeshBasicMaterial({
          color: ink,
          transparent: true,
          opacity: 0.09,
          depthWrite: false,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }),
      ),
    );
  }
  return result;
}
