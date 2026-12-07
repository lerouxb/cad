import { curveIsClosed, curvePointAt, curveTangentAt, getEdges, getHashCode, vertexPosition,
  verticesOfEdge, type Edge, type Solid, type Vertex } from "brepjs";
import type { EdgeRef } from "../core/kernel/protocol";
import type { Vec3 } from "../core/types";

interface End { edge: number; vertex: number; direction: Vec3 }

/** Follow the unique G1 continuation at each topological vertex. */
export function tangentChains(solid: Solid, refs: Map<number, EdgeRef>, seedHashes: number[]): Set<number> {
  const ends = new Map<number, End[]>(), incident = new Map<number, End[]>();
  for (const edge of getEdges(solid)) {
    const hash = getHashCode(edge);
    const ref = refs.get(hash);
    if (!ref || ref.faces[0] === ref.faces[1] || curveIsClosed(edge)) continue;
    const vertices = verticesOfEdge(edge);
    try {
      if (vertices.length !== 2) continue;
      const start = curvePointAt(edge as Edge, 0);
      const positions = vertices.map(v => vertexPosition(v as Vertex));
      const distance = (p: Vec3) => Math.hypot(p[0] - start[0], p[1] - start[1], p[2] - start[2]);
      const first = distance(positions[0]!) <= distance(positions[1]!) ? 0 : 1;
      const pair = vertices.map((v, i) => {
        const atStart = i === first;
        const tangent = curveTangentAt(edge as Edge, atStart ? 0 : 1);
        const scale = (atStart ? 1 : -1) / Math.hypot(...tangent);
        const direction: Vec3 = [tangent[0] * scale, tangent[1] * scale, tangent[2] * scale];
        return { edge: hash, vertex: getHashCode(v), direction };
      });
      ends.set(hash, pair);
      for (const end of pair) {
        const list = incident.get(end.vertex) ?? [];
        list.push(end);
        incident.set(end.vertex, list);
      }
    } finally { for (const vertex of vertices) vertex.delete(); }
  }
  const chain = new Set(seedHashes);
  for (const hash of chain) {
    for (const end of ends.get(hash) ?? []) {
      const [x, y, z] = end.direction;
      const forward = incident.get(end.vertex)?.filter(other => other.edge !== hash &&
        x * other.direction[0] + y * other.direction[1] + z * other.direction[2] < -1 + 1e-8);
      if (forward?.length === 1) chain.add(forward[0]!.edge);
    }
  }
  return chain;
}
