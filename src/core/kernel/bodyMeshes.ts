import type { BodyMesh, RenderedBody } from "./protocol";

/** Combine tessellations for display and ray picking. The original face/edge
 * references still belong to the individual exact solids in the worker. */
export function meshForBodies(bodies: readonly RenderedBody[]): BodyMesh | null {
  if (bodies.length === 0) return null;
  const first = bodies[0]!.mesh;
  const bodyRanges: NonNullable<BodyMesh["bodyRanges"]> = [];
  let start = 0;
  for (const { id, mesh } of bodies) {
    bodyRanges.push({ id, start, count: mesh.indices.length });
    start += mesh.indices.length;
  }
  if (bodies.length === 1) return {
    ...first, bodyRanges, edgeGroups: first.edgeGroups.map(group => ({ ...group, bodyId: bodies[0]!.id })),
  };
  const sizes = bodies.reduce(
    (n, { mesh }) => ({
      positions: n.positions + mesh.positions.length,
      indices: n.indices + mesh.indices.length,
      edges: n.edges + mesh.edgePositions.length,
    }),
    { positions: 0, indices: 0, edges: 0 },
  );
  const result: BodyMesh = {
    bodyRanges,
    positions: new Float32Array(sizes.positions),
    normals: new Float32Array(sizes.positions),
    indices: new Uint32Array(sizes.indices),
    edgePositions: new Float32Array(sizes.edges),
    faceGroups: [],
    edgeGroups: [],
    stats: {
      ...first.stats,
      bounds: [...first.stats.bounds],
      volume: 0,
      bodies: 0,
      shells: 0,
      faces: 0,
      edges: 0,
      triangles: 0,
    },
  };
  let positions = 0,
    indices = 0,
    edges = 0;
  for (const { mesh, id } of bodies) {
    result.positions.set(mesh.positions, positions);
    result.normals.set(mesh.normals, positions);
    result.edgePositions.set(mesh.edgePositions, edges);
    for (let i = 0; i < mesh.indices.length; i++)
      result.indices[indices + i] = mesh.indices[i]! + positions / 3;
    for (const group of mesh.faceGroups)
      result.faceGroups.push({ ...group, start: indices + group.start });
    for (const group of mesh.edgeGroups)
      result.edgeGroups.push({ ...group, bodyId: id, start: edges / 6 + group.start });
    for (const prop of ["volume", "bodies", "shells", "faces", "edges", "triangles"] as const)
      result.stats[prop] += mesh.stats[prop];
    result.stats.valid &&= mesh.stats.valid;
    for (let i = 0; i < 3; i++) {
      result.stats.bounds[i] = Math.min(result.stats.bounds[i]!, mesh.stats.bounds[i]!);
      result.stats.bounds[i + 3] = Math.max(result.stats.bounds[i + 3]!, mesh.stats.bounds[i + 3]!);
    }
    if (mesh.diff) result.diff = mesh.diff;
    positions += mesh.positions.length;
    indices += mesh.indices.length;
    edges += mesh.edgePositions.length;
  }
  return result;
}
