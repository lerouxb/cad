import type { Vec3 } from "./types";

export function normalize3(vector: Vec3): Vec3 {
  const length = Math.hypot(vector[0], vector[1], vector[2]) || 1;
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

export function rotateAboutAxis(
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
