import { tangentChains } from "./tangentChains";
import { measureBoltCircle, type CircularRim } from "../core/kernel/boltCircle";
import { seatDepth } from "../core/features/hole";
import { displayTolerance, openDisplayCache, type ImportDisplayCache } from "./importDisplayCache";
import { rotateAboutAxis } from "../core/rotation";
import { frameFromNormalAndOrigin, worldPlaneFrame } from "../core/doc/support";
import { readStepParts, stepColor } from "./stepParts";
import type { BodyFaceTarget, BodyRotation, FaceAlignment } from "../core/doc/types";
import { offsetSectionWall, onSegment, sectionPoint } from "./extrudedOffset";
import { offsetTurnedSection } from "./revolvedOffset";
import { revolvedCavity } from "./revolvedShell";
import type { KernelSeamFeature, KernelRevolveFeature, KernelDatumAxis, KernelHoleFeature, KernelExtrudeFeature, KernelMirrorFeature, KernelPatternFeature, KernelSplitFeature } from "../core/kernel/protocol";
import { revolveProfileError } from "../core/features/revolve";
import { importedBodyId, bodyCreatorId, copyOutputId, patternInstances, patternParameterError, splitOutputId } from "../core/doc/bodies";
import {
  OcctWasmAdapter,
  HASH_CODE_MAX,
  addHoles,
  adjacentFaces,
  assignRoles,
  cut,
  faceAxis,
  applyMatrix,
  captureHint,
  castShape,
  chamferWithEvolution,
  circle,
  classifyPointOnFace,
  cylinder,
  clearMeshCache,
  clone,
  compound,
  createRef,
  curveLength,
  curvePointAt,
  cutWithEvolution,
  exportSTEP,
  exportSTL,
  extrude,
  face,
  faceCenter,
  faceGeomType,
  facesOfEdge,
  filletWithEvolution,
  fuse,
  fuseAll,
  fuseWithEvolution,
  intersectWithEvolution,
  getBounds,
  getCurveType,
  getEdges,
  getFaces,
  getHashCode,
  getShells,
  getSolids,
  getVertices,
  innerWires,
  isEmpty,
  isValid,
  isShell,
  isSolid,
  line,
  loft,
  measureDistance,
  measureLength,
  measureLinearProps,
  measureSurfaceProps,
  measureVolume,
  measureVolumeProps,
  normalAt,
  outerWire,
  offsetWire2D,
  registerKernel,
  projectPointOnFace,
  revolve,
  resolveRef,
  shape,
  shellWithEvolution,
  sharedEdges,
  solidFromShell,
  threePointArc,
  toBufferGeometryData,
  translate,
  updateRoles,
  unwrap,
  verticesOfEdge,
  vertexPosition,
  wireLoop,
  withScope,
  type ClosedWire,
  type Edge,
  type Face,
  type Matrix4x4,
  type PlanarWire,
  type RoleTable,
  type Shape3D,
  type Solid,
  type ValidSolid,
} from "brepjs";
import { JoinType, OcctKernel, type ShapeHandle } from "occt-wasm";
import type { PlaneFrame, Vec2, Vec3 } from "../core/types";
import type {
  FitResult,
  MeshTimings,
  BodyDiff,
  BodyMesh,
  RenderedBody,
  DiffMesh,
  EdgeRef,
  ExtrudeParams,
  FeatureBuildStatus,
  KernelEdgeBlendFeature,
  KernelFeature,
  KernelOffsetFaceFeature,
  KernelShellFeature,
  KernelRequest,
  MeasureResult,
  MeasureTarget,
  ProfileRegion,
  RevolveParams,
  KernelResponse,
  ProfileLoop,
  TopoRef,
} from "../core/kernel/protocol";
import { faceRefKey, edgeRefKey } from "../core/kernel/protocol";
import {
  offsetCurvedNeighbourMessage,
  offsetHoleWallMessage,
  offsetHorizontalCylinderMessage,
  offsetMixedSlantedCurvedMessage,
  offsetMultipleCylinderSelectionMessage,
  offsetNonConvexFaceMessage,
  offsetPartialCapMessage,
  offsetSelectedSurfaceMessage,
  offsetTangentFilletMessage,
} from "../core/features/offsetDiagnostics";

// This file only runs inside a dedicated worker.
declare const self: DedicatedWorkerGlobalScope;

let kernelReady: Promise<void> | null = null;
let kernelAdapter: OcctWasmAdapter | null = null;
let rawKernel: OcctKernel | null = null;
// A live preview is absent from the committed prefix cache. Hold just its last
// result so an idle drawing request can use it, then dispose it on the next build.
let lastPreview: { key: string; solid: Shape3D } | null = null;

function ensureKernel(): Promise<void> {
  kernelReady ??= (async () => {
    const kernel = await OcctKernel.init();
    const adapter = OcctWasmAdapter.fromKernel(kernel);
    registerKernel("occt-wasm", adapter);
    kernelAdapter = adapter;
    rawKernel = kernel;
  })();
  return kernelReady;
}

// Disk reads and writes yield. Preserve request order and prefix ownership across them.
let queue = Promise.resolve();
self.onmessage = (event: MessageEvent<KernelRequest>) => {
  queue = queue.then(() => handle(event.data));
};

async function handle(request: KernelRequest): Promise<void> {
  try {
    await ensureKernel();

    if (request.type === "init") {
      reply({ type: "ready", kernel: "occt-wasm" });
      return;
    }

    if (request.type === "releaseStepInspection" || request.type === "inspectStep") {
      if (request.type === "releaseStepInspection" && inspection?.id !== request.requestId) return;
      inspection?.catalog.dispose();
      inspection = undefined;
      if (request.type === "inspectStep") {
        const catalog = readStepParts(rawKernel!, request.source);
        inspection = { forRebuild: request.forRebuild, id: request.requestId, source: request.source, catalog };
        reply({ type: "stepInspection", requestId: request.requestId, parts: catalog.parts });
      }
      return;
    }
    if (request.type === "stepDrawing") {
      const entry = solidCache.get(request.key);
      const drawing = entry?.created && entry.created.length > 1
        ? compound(entry.created.map(body => body.solid)) : undefined;
      const solid = lastPreview?.key === request.key
        ? lastPreview.solid : drawing ?? entry?.changed.solid;
      let path: string | null = null;
      if (solid && rawKernel && kernelAdapter) {
        try {
          path = stepDrawingPath(rawKernel, kernelAdapter.shapeId(solid.wrapped) as ShapeHandle);
        } catch {
          // Drawing is optional. The build and its diagnostics stay authoritative.
        }
      }
      drawing?.delete();
      reply({ type: "stepDrawing", key: request.key, path });
      return;
    }

    if (request.type === "blendEdges") {
      const prefix = solidCache.get(request.cacheKey);
      const seed = request.seeds[0];
      const body = prefix && seed && (request.bodyId ? prefix.bodies.get(request.bodyId) :
        bodyForSource(prefix, seed.kind === "face" ? seed.source : seed.faces[0].source));
      if (!body) throw new Error("The selected body is no longer available.");
      const refs = topoEdgeRefs(body.solid, topoRefs(body.solid, body.roles, new Map()));
      const hashes = new Set<number>();
      for (const input of request.seeds) {
        if (input.kind === "face") {
          const resolved = resolveFaceOnSolid(body.solid, body.roles, input);
          if ("broken" in resolved) throw new Error("The selected face could not be resolved.");
          for (const edge of getEdges(resolved.face)) hashes.add(getHashCode(edge));
        } else {
          const resolved = resolveEdgeOnSolid(body.solid, body.roles, input);
          if ("broken" in resolved) throw new Error(resolved.broken);
          hashes.add(getHashCode(resolved.edge));
        }
      }
      const selected = seed.kind === "face" ? hashes : tangentChains(body.solid, refs, [...hashes]);
      const edges: EdgeRef[] = [];
      for (const hash of selected) {
        const ref = refs.get(hash);
        if (ref && ref.faces[0] !== ref.faces[1]) edges.push(ref);
      }
      if (!edges.length) throw new Error("The selection has no pickable boundary edges.");
      reply({ type: "blendEdges", requestId: request.requestId, edges });
      return;
    }
    if (request.type === "faceBoundary") {
      const prefix = solidCache.get(request.cacheKey);
      const entry = prefix && bodyForSource(prefix, request.ref.source);
      if (!entry) {
        reply({
          type: "faceBoundary",
          requestId: request.requestId,
          ok: false,
          message: "The source prefix solid is no longer cached.",
        });
        return;
      }
      const boundary = faceBoundary(entry.solid, entry.roles, request.ref);
      if (!boundary || "broken" in boundary) {
        const reason = boundary?.broken ?? "not-found";
        reply({
          type: "faceBoundary",
          requestId: request.requestId,
          ok: false,
          message:
            reason === "deleted"
              ? "The referenced face was deleted from the source body."
              : reason === "ambiguous"
                ? "The referenced face is ambiguous on the source body."
                : "The referenced face was not found on the source body.",
        });
        return;
      }
      reply({
        type: "faceBoundary",
        requestId: request.requestId,
        ok: true,
        ...boundary,
      });
      return;
    }

    if (request.type === "edgeBoundary") {
      const prefix = solidCache.get(request.cacheKey);
      const entry = prefix && bodyForSource(prefix, request.ref.faces[0].source);
      if (!entry) {
        reply({
          type: "edgeBoundary",
          requestId: request.requestId,
          ok: false,
          message: "The source prefix solid is no longer cached.",
        });
        return;
      }
      const boundary = edgeBoundary(entry.solid, entry.roles, request.ref);
      if (!boundary || "broken" in boundary) {
        reply({
          type: "edgeBoundary",
          requestId: request.requestId,
          ok: false,
          message:
            boundary?.broken ??
            "The referenced edge was not found on the source body.",
        });
        return;
      }
      reply({
        type: "edgeBoundary",
        requestId: request.requestId,
        ok: true,
        ...boundary,
      });
      return;
    }

    if (request.type === "checkFit") {
      const prefix = solidCache.get(request.cacheKey);
      const target = prefix?.bodies.get(request.targetBodyId);
      if (!prefix || !target || bodyCreatorId(target.id) === request.importId)
        throw new Error("Choose an available target body outside the STEP import.");
      const parts = [...prefix.bodies.values()].filter(body => bodyCreatorId(body.id) === request.importId);
      if (!parts.length) throw new Error("This import has no bodies at the current step.");
      const handle = (body: typeof target) => kernelAdapter!.shapeId(body.solid.wrapped) as ShapeHandle;
      const kernel = rawKernel!;
      const targetShape = handle(target);
      const bounds = kernel.getBoundingBox(targetShape);
      const result: FitResult = { clear: 0, findings: [] };
      for (const part of parts) {
        try {
          const shape = handle(part);
          const box = kernel.getBoundingBox(shape);
          const separation = Math.max(bounds.xmin - box.xmax, box.xmin - bounds.xmax,
            bounds.ymin - box.ymax, box.ymin - bounds.ymax, bounds.zmin - box.zmax, box.zmin - bounds.zmax);
          if (separation <= 1e-6) {
            const common = kernel.common(targetShape, shape);
            try {
              const volume = Math.abs(kernel.getVolume(common));
              if (!Number.isFinite(volume)) throw new Error("Could not measure the shared volume.");
              if (volume > 1e-6) {
                const overlap: Extract<FitResult["findings"][number], { kind: "overlap" }> = { bodyId: part.id, kind: "overlap", volume };
                if (request.sectionMeshes) {
                  try {
                    const { positions, indices } = kernel.tessellate(common, { linearDeflection: 0.02 });
                    if (!indices.length) throw new Error("Empty overlap mesh.");
                    overlap.mesh = { positions, indices };
                  } catch { overlap.displayError = "Section outline unavailable"; }
                }
                result.findings.push(overlap);
                continue;
              }
            } finally { kernel.release(common); }
            const distance = kernel.distanceBetween(targetShape, shape);
            if (!Number.isFinite(distance) || distance < 0) throw new Error("Could not measure the gap.");
            if (distance <= 1e-6) {
              result.findings.push({ bodyId: part.id, kind: "contact" });
              continue;
            }
          }
          result.clear++;
        } catch (error) {
          result.findings.push({ bodyId: part.id, kind: "failed", message: errorMessage(error) });
        }
      }
      reply({ type: "fitChecked", requestId: request.requestId, result });
      return;
    }

    if (request.type === "measure") {
      const entry = solidCache.get(request.cacheKey);
      if (!entry) {
        reply({
          type: "measured",
          requestId: request.requestId,
          ok: false,
          message:
            "The current body is not ready to measure. Rebuild it and try again.",
        });
        return;
      }
      try {
        const only = request.targets.length === 1 ? request.targets[0] : null;
        const body = only?.kind === "edge" && only.bodyId ? entry.bodies.get(only.bodyId) : undefined;
        reply({
          type: "measured",
          requestId: request.requestId,
          ok: true,
          result: body ? measureTargets(body.solid, body.roles, request.targets) : withPrefixShape(entry, (solid, roles) => measureTargets(solid, roles, request.targets)),
        });
      } catch (error) {
        reply({
          type: "measured",
          requestId: request.requestId,
          ok: false,
          message: errorMessage(error),
        });
      }
      return;
    }

    if (request.type === "export") {
      const entry = solidCache.get(request.cacheKey);
      if (!entry) {
        reply({
          type: "exportError",
          requestId: request.requestId,
          message:
            "The current body is not ready to export. Rebuild it and try again.",
        });
        return;
      }
      try {
        // The export meshes the solid itself; drop cached tessellations whose
        // buffers may have been transferred to the main thread.
        if (request.format === "stl") clearMeshCache();
        const encode = (solid: Shape3D) => unwrap(
          request.format === "stl"
            ? exportSTL(solid, { binary: true, tolerance: 0.05 })
            : exportSTEP(solid),
        );
        const body = request.bodyId === undefined ? undefined : entry.bodies.get(request.bodyId);
        if (request.bodyId !== undefined && !body) throw new Error("The selected body is unavailable at this step.");
        const blob = body ? encode(body.solid) : withPrefixShape(entry, encode);
        const data = await blob.arrayBuffer();
        reply(
          {
            type: "exported",
            requestId: request.requestId,
            format: request.format,
            data,
          },
          [data],
        );
      } catch (error) {
        reply({
          type: "exportError",
          requestId: request.requestId,
          message: errorMessage(error),
        });
      }
      return;
    }

    const started = performance.now();
    const assembly = request.features.find(f => f.kind === "stepImport" && (f.partKeys?.length ?? 0) > 2);
    const cache = assembly?.kind === "stepImport" && !request.features.some(f => f.preview)
      ? await openDisplayCache(assembly) : undefined;
    const timings = request.profileMesh ? { faceMs: 0, edgeMs: 0, pickMs: 0, healthMs: 0 } : undefined;
    let built: ReturnType<typeof buildFeatures>;
    try {
      built = buildFeatures(request.features, assembly ? message => reply({ type: "progress", gen: request.gen, message }) : undefined, timings, cache, assembly?.featureId);
    } finally { await cache?.finish(); }
    if (!built.bodies.length) {
      reply({
        type: "error",
        gen: request.gen,
        message: "No solid feature could be built.",
        features: built.features,
      });
      return;
    }
    const transfer: ArrayBuffer[] = [];
    for (const {mesh} of built.bodies) {
      mesh.stats.buildMs = performance.now() - started;
      transfer.push(mesh.positions.buffer as ArrayBuffer, mesh.normals.buffer as ArrayBuffer,
        mesh.indices.buffer as ArrayBuffer, mesh.edgePositions.buffer as ArrayBuffer);
      for (const part of [mesh.diff?.added, mesh.diff?.removed, mesh.diff?.ghost]) {
        if (part) transfer.push(part.positions.buffer as ArrayBuffer, part.normals.buffer as ArrayBuffer, part.indices.buffer as ArrayBuffer);
      }
    }
    const profile = timings && { ...timings, cachedMeshes: cache?.hits ?? 0, transferBytes: transfer.reduce((n, buffer) => n + buffer.byteLength, 0),
      sentAt: performance.timeOrigin + performance.now() };
    reply(
      { type: "result", profile, gen: request.gen, bodies: built.bodies, features: built.features },
      transfer,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (request.type === "blendEdges") { reply({ type: "blendEdges", requestId: request.requestId, error: message }); return; }
    if (request.type === "checkFit") {
      reply({ type: "fitChecked", requestId: request.requestId, error: message });
      return;
    }
    if (request.type === "inspectStep") {
      reply({ type: "stepInspection", requestId: request.requestId, error: message });
      return;
    }
    const gen = request.type === "rebuild" ? request.gen : 0;
    reply({ type: "error", gen, message });
  }
}

function reply(message: KernelResponse, transfer?: Transferable[]): void {
  self.postMessage(message, { transfer: transfer ?? [] });
}

/** Measure the body, one face/edge, or the distance/angle between two. */
function measureTargets(
  solid: Shape3D,
  roles: RoleTable,
  targets: readonly MeasureTarget[],
): MeasureResult {
  type Face3D = Parameters<typeof captureHint>[0];
  const faces: Face3D[] = [];
  const edges: Edge[] = [];
  try {
    for (const target of targets) {
      if (target.kind === "face") {
        const resolved = resolveFaceOnSolid(solid, roles, target.ref);
        if ("broken" in resolved) {
          throw new Error(
            "The selected face no longer exists on the current body.",
          );
        }
        faces.push(resolved.face as Face3D);
      } else {
        const resolved = resolveEdgeOnSolid(solid, roles, target.ref);
        if ("broken" in resolved) throw new Error(resolved.broken);
        edges.push(resolved.edge);
      }
    }

    if (faces.length === 0 && edges.length === 0) {
      const volume = unwrap(measureVolumeProps(solid));
      const surface = unwrap(measureSurfaceProps(solid));
      return {
        volume: volume.volume,
        area: surface.area,
        centerOfMass: volume.centerOfMass,
      };
    }

    if (faces.length === 0 && edges.length === 1) {
      const edge = edges[0]!;
      const linear = unwrap(measureLinearProps(edge));
      const result: MeasureResult = {
        straightEdge: getCurveType(edge) === "LINE",
        length: linear.length,
        centerOfMass: linear.centerOfMass,
      };
      const radius = circularEdgeRadius(edge);
      if (radius !== null) result.radius = radius;
      return result;
    }

    if (edges.length === 0 && faces.length === 1) {
      const face = faces[0]! as unknown as Face;
      const surface = unwrap(measureSurfaceProps(face));
      let perimeter = 0;
      const outer = outerWire(face);
      if (outer) perimeter += unwrap(measureLength(outer));
      for (const inner of innerWires(face)) {
        if (inner) perimeter += unwrap(measureLength(inner));
      }
      return {
        area: surface.area,
        perimeter,
        centerOfMass: surface.centerOfMass,
      };
    }

    if (targets.length > 2) {
      const rims: CircularRim[] = [];
      for (const edge of edges) {
        const center = circularRimCenter(edge);
        if (!center) return {};
        const radial = (t: number) => add(curvePointAt(edge, t), scale(center, -1));
        rims.push({ center, normal: unit(crossVector(radial(0), radial(0.25))) });
      }
      return faces.length ? {} : { boltCircle: measureBoltCircle(rims) };
    }

    // Two targets: exact minimum distance, plus an angle when it is meaningful.
    const result: MeasureResult = {};
    try {
      const [first, second] = [...faces, ...edges];
      result.distance = unwrap(measureDistance(first!, second!));
    } catch {
      // Distance is undefined for exotic pairs; the shape metrics still show.
    }
    if (faces.length === 2 && faces.every(face => faceGeomType(face) === "PLANE")) {
      const a = captureHint(faces[0]! as unknown as Face).normal;
      const b = captureHint(faces[1]! as unknown as Face).normal;
      if (a && b) result.angle = angleBetween(a, b);
    }
    if (edges.length === 2) {
      const [a, b] = edges.map(circularRimCenter);
      if (a && b) result.centerDistance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (
        getCurveType(edges[0]!) === "LINE" &&
        getCurveType(edges[1]!) === "LINE"
      ) {
        result.angle = angleBetween(
          directionOf(edges[0]!),
          directionOf(edges[1]!),
        );
      }
    }
    return result;
  } finally {
    // `sharedEdges` returns caller-owned handles; faces are borrowed.
    for (const edge of edges) edge.delete();
  }
}

function directionOf(edge: Edge): Vec3 {
  const start = curvePointAt(edge, 0);
  const end = curvePointAt(edge, 1);
  return [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
}

function angleBetween(a: Vec3, b: Vec3): number {
  const lengths = Math.hypot(...a) * Math.hypot(...b);
  if (lengths < 1e-12) return 0;
  const dot =
    Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / lengths;
  return (Math.acos(Math.min(1, Math.max(0, dot))) * 180) / Math.PI;
}

/** Diametrically opposite points on a complete circle give its analytic centre. */
function circularRimCenter(edge: Edge): Vec3 | null {
  if (getCurveType(edge) !== "CIRCLE") return null;
  const start = curvePointAt(edge, 0), end = curvePointAt(edge, 1);
  if (Math.hypot(start[0] - end[0], start[1] - end[1], start[2] - end[2]) > 1e-7) return null;
  const opposite = curvePointAt(edge, 0.5);
  return [(start[0] + opposite[0]) / 2, (start[1] + opposite[1]) / 2, (start[2] + opposite[2]) / 2];
}

function circularEdgeRadius(edge: Edge): number | null {
  if (getCurveType(edge) !== "CIRCLE") return null;
  return circumradius(curvePointAt(edge, 0), curvePointAt(edge, 1 / 3), curvePointAt(edge, 2 / 3));
}

function circumradius(a: Vec3, b: Vec3, c: Vec3): number | null {
  const ab = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const bc = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
  const ca = Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
  const cross = [
    (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
    (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
  ];
  const area = Math.hypot(...cross) / 2;
  if (area < 1e-9) return null;
  return (ab * bc * ca) / (4 * area);
}

interface PrismSource {
  id: string;
  params: ExtrudeParams;
}
type PrismTool = PrismSource & { operation: "join" | "cut" };
interface PrismHistory {
  source: PrismSource;
  tools: readonly PrismTool[];
}

interface BodyState {
  unchangedImport?: string;
  importedColor?: string;
  prism?: PrismHistory;
  id: string;
  solid: Solid;
  roles: RoleTable;
  /** Exact section and fixed sketch tools available for a local turned-face edit. */
  turn?: { params: RevolveParams; tools: readonly { operation: "cut" | "join"; params: ExtrudeParams }[] };
}

interface PrefixEntry {
  cuts?: PlacedCut[];
  extrudeStart?: number;
  holeStockThickness?: number;
  splitFrame?: PlaneFrame;
  axis?: [Vec3, Vec3];
  created?: BodyState[];
  consumedSources: ReadonlyMap<string, "combine" | "split">;
  changed: BodyState;
  bodies: ReadonlyMap<string, BodyState>;
}

/** Older single-body parts can have a stale role recovered from its geometric hint. */
function bodyForSource(prefix: PrefixEntry, source: string): BodyState | undefined {
  if (prefix.consumedSources.has(source)) return undefined;
  if (prefix.bodies.size === 1 && bodyCreatorId(source) === source &&
      (bodyCreatorId(prefix.changed.id) !== source || prefix.changed.roles.has(source))) return prefix.changed;
  return [...prefix.bodies.values()].find(body => body.roles.has(source));
}

function currentFacePlane(bodies: ReadonlyMap<string, BodyState>, target: BodyFaceTarget) {
  const body = bodies.get(target.bodyId);
  const hashes = body?.roles.get(target.ref.source)?.get(target.ref.role);
  if (body && hashes?.length) {
    const faces = getFaces(body.solid).filter(face => hashes.includes(getHashCode(face)));
    const match = faces.length === 1 ? { face: faces[0]! } : resolveFaceOnSolid(body.solid, body.roles, target.ref);
    if ("face" in match && hashes.includes(getHashCode(match.face))) {
      const hint = captureHint(match.face);
      if (hint.surfaceType === "PLANE" && hint.centroid && hint.normal) return { origin: hint.centroid, normal: unit(hint.normal), face: match.face };
    }
  }
  throw new Error("The referenced planar face is missing or ambiguous. Pick its replacement.");
}

function buildSeam(feature: KernelSeamFeature, bodies: ReadonlyMap<string, BodyState>): BodyState[] {
  const lip = currentFacePlane(bodies, { bodyId: feature.targetBodyId, ref: feature.rim });
  const groove = currentFacePlane(bodies, feature.mate);
  if (feature.targetBodyId === feature.mate.bodyId || dot(lip.normal, groove.normal) > -0.99999)
    throw new Error("Choose opposing planar rims on two different bodies.");
  if (!(feature.clearance >= 0.05 && feature.clearance <= 0.6)) throw new Error("Flank clearance must be between 0.05 and 0.60 mm.");
  return withScope(scope => {
    const lipWire = scope.track(outerWire(lip.face));
    const grooveWire = scope.track(outerWire(groove.face));
    // Both tools follow the lip outline. Translate it along the mating normal so
    // an exploded lid still receives its groove in the assembled position.
    const delta = scale(lip.normal, dot(add(groove.origin, scale(lip.origin, -1)), lip.normal));
    const placed = scope.track(translate(lipWire, delta));
    const a = scope.track(unwrap(face(placed as ClosedWire & PlanarWire)));
    const b = scope.track(unwrap(face(grooveWire as ClosedWire & PlanarWire)));
    const lipPrism = scope.track(unwrap(extrude(a, lip.normal)));
    const matePrism = scope.track(unwrap(extrude(b, lip.normal)));
    const common = scope.track(unwrap(intersectWithEvolution(lipPrism, matePrism)).shape);
    const overlap = unwrap(measureVolume(common));
    if (Math.abs(unwrap(measureVolume(lipPrism)) - overlap) > 1e-4 || Math.abs(unwrap(measureVolume(matePrism)) - overlap) > 1e-4)
      throw new Error("The two outer rim outlines must coincide when assembled. Pick the outside rim of the mating body.");
    const results: BodyState[] = [];
    try {
      for (const isLip of [true, false]) {
        const input = bodies.get(isLip ? feature.targetBodyId : feature.mate.bodyId)!;
        const wire = isLip ? lipWire : placed;
        const gap = isLip ? 0 : feature.clearance;
        const outside = scope.track(unwrap(offsetWire2D(wire, -(0.7 - gap), "intersection")));
        const inside = scope.track(unwrap(offsetWire2D(wire, -(1.7 + gap), "intersection")));
        const outerFace = scope.track(unwrap(face(outside as ClosedWire & PlanarWire)));
        const ring = scope.track(addHoles(outerFace, [inside as ClosedWire & PlanarWire]));
        const tool = scope.track(unwrap(extrude(ring, scale(lip.normal, isLip ? 1 : 1.1))));
        const result = unwrap(isLip ? fuseWithEvolution(input.solid, tool) : cutWithEvolution(input.solid, tool));
        const solid = result.shape as Solid;
        try {
          const change = (unwrap(measureVolume(solid)) - unwrap(measureVolume(input.solid))) * (isLip ? 1 : -1);
          if (!isValid(solid) || getSolids(solid).length !== 1 || Math.abs(change - unwrap(measureVolume(tool))) > 1e-4)
            throw new Error("The rim needs enough continuous stock for the full seam.");
          const toolRoles: RoleTable = new Map([[feature.featureId, assignRoles(tool, isLip ? "lip" : "groove")]]);
          let roles: RoleTable = new Map([...input.roles, ...toolRoles]);
          for (const origin of roles.keys()) roles = updateRoles(roles, origin, result.evolution);
          results.push({ ...input, solid, roles: adoptUntrackedFaces(solid, tool, feature.featureId, toolRoles, roles), turn: undefined, prism: undefined });
        } catch (error) { solid.delete(); throw error; }
      }
      return results;
    } catch (error) { for (const result of results) result.solid.delete(); throw error; }
  });
}

interface CutPlane {
  origin: Vec3;
  normal: Vec3;
  offsetOrigin: Vec3;
  boundary?: Uint8Array;
}

interface CutLimits {
  start?: CutPlane;
  end?: CutPlane;
  localStart: number;
}

/** Keep the seed's trimmed face in world space even after the cut changes its topology. */
function cutLimits(feature: KernelExtrudeFeature, bodies: ReadonlyMap<string, BodyState>): CutLimits {
  const normal = feature.params.frame?.normal ?? [0, 0, 1];
  function plane(ref: KernelExtrudeFeature["limit"], offset: number): CutPlane | undefined {
    if (!ref) return undefined;
    const support = "frame" in ref ? ref.frame : currentFacePlane(bodies, ref);
    const boundary = feature.operation === "cut" && "face" in support
      ? rawKernel!.toBREPBinary(kernelAdapter!.shapeId(support.face.wrapped) as ShapeHandle) : undefined;
    return { origin: support.origin, normal: support.normal, offsetOrigin: add(support.origin, scale(normal, offset)), boundary };
  }
  const localStart = feature.params.startOffset ?? 0;
  return { start: plane(feature.startLimit, localStart), end: plane(feature.limit, feature.endOffset ?? 0), localStart };
}

function limitedExtrusion(params: ExtrudeParams, limits: CutLimits, repeated: boolean): ExtrudeParams {
  const frame = params.frame ?? worldPlaneFrame("XY");
  function coordinate(plane: CutPlane, row: string) {
    if (Math.abs(dot(frame.normal, plane.normal)) < 1 - 1e-7) throw new Error(`Choose a ${row} plane parallel to the sketch.`);
    const along = (point: Vec3) => dot(point, frame.normal) - dot(frame.origin, frame.normal);
    if (repeated && plane.boundary) {
      // Intersect the actual trimmed face with a thin prism across its unoffset plane.
      const probe = buildSolid({ ...params, symmetric: false, height: 0.02, startOffset: along(plane.origin) - 0.01 }, null);
      try {
        const face = rawKernel!.fromBREPBinary(plane.boundary);
        try {
          const contact = rawKernel!.common(face, kernelAdapter!.shapeId(probe.wrapped) as ShapeHandle);
          try {
            if (rawKernel!.getSurfaceArea(contact) < 1e-9) throw new Error(`The profile misses the ${row} face. Change the placement or pick another face on the source cut.`);
          } finally { rawKernel!.release(contact); }
        } finally { rawKernel!.release(face); }
      } finally { probe.delete(); }
    }
    return along(plane.offsetOrigin);
  }
  const start = limits.start ? coordinate(limits.start, "start") : limits.localStart;
  if (!limits.end) return { ...params, startOffset: start };
  const end = coordinate(limits.end, "end");
  if (Math.abs(end - start) < 1e-7) throw new Error("The end plane coincides with the start of the extrusion.");
  return { ...params, startOffset: Math.min(start, end), height: Math.abs(end - start), symmetric: false };
}

function targetBodyId(feature: Exclude<KernelFeature, KernelDatumAxis>, bodies: ReadonlyMap<string, BodyState>, consumedSources: ReadonlyMap<string, "combine" | "split">): string {
  if ("targetBodyId" in feature && feature.targetBodyId && consumedSources.has(feature.targetBodyId) &&
      !("operation" in feature && feature.operation === "new")) {
    const split = consumedSources.get(feature.targetBodyId) === "split";
    throw new UnresolvedInputs(split ? "Split Body consumed the original target. Choose a surviving half or restore the input."
      : "The target body was consumed by Combine. Edit Combine and choose Keep tool, or restore the body.", { missingBodyId: feature.targetBodyId });
  }
  if (feature.kind === "stepImport") return feature.featureId;
  if (feature.kind === "hole") {
    if (!bodies.has(feature.targetBodyId)) throw new UnresolvedInputs("The drilling target is missing. Pick another body or restore it.", { missingBodyId: feature.targetBodyId });
    return feature.targetBodyId;
  }
  if (feature.kind === "mirror") {
    if (!bodies.has(feature.targetBodyId)) throw new UnresolvedInputs("The mirror source is missing. Restore or reselect its body.", { missingBodyId: feature.targetBodyId });
    return feature.targetBodyId;
  }
  if (feature.kind === "pattern") {
    if (!bodies.has(feature.targetBodyId)) throw new UnresolvedInputs("The pattern source is missing. Restore or reselect its body.", { missingBodyId: feature.targetBodyId });
    return feature.targetBodyId;
  }
  if (feature.kind === "shell" && feature.targetBodyId) {
    if (!bodies.has(feature.targetBodyId)) throw new UnresolvedInputs("The body to shell is missing. Restore or reselect it.", { missingBodyId: feature.targetBodyId });
    return feature.targetBodyId;
  }
  if (feature.kind === "split") {
    if (!bodies.has(feature.targetBodyId)) throw new UnresolvedInputs("The body to split is missing. Restore or reselect it.", { missingBodyId: feature.targetBodyId });
    return feature.targetBodyId;
  }
  if (feature.kind === "seam") return feature.targetBodyId;
  if (feature.kind === "combine") {
    if (feature.targetBodyId === feature.toolBodyId) throw new Error("Choose two different bodies.");
    if (!bodies.has(feature.targetBodyId)) throw new UnresolvedInputs("The target body is missing. Reselect it or restore its earlier step.", { missingBodyId: feature.targetBodyId });
    if (!bodies.has(feature.toolBodyId)) throw new UnresolvedInputs("The tool body is missing. Reselect it or restore its earlier step.", { missingBodyId: feature.toolBodyId });
    return feature.targetBodyId;
  }
  if (feature.kind === "move") {
    if (!bodies.has(feature.targetBodyId)) throw new UnresolvedInputs("The body to move is missing. Restore its creating step.", { missingBodyId: feature.targetBodyId });
    return feature.targetBodyId;
  }
  if ("operation" in feature) {
    if (feature.operation === "new") return feature.featureId;
    if (feature.targetBodyId) {
      if (!bodies.has(feature.targetBodyId))
        throw new UnresolvedInputs(
          `Missing target body for ${feature.operation}. Reselect its body or restore the creating step.`, { missingBodyId: feature.targetBodyId },
        );
      return feature.targetBodyId;
    }
  }
  const sources = "edges" in feature ? feature.edges.flatMap(edge => edge.faces.map(face => face.source))
    : "faces" in feature ? feature.faces.map(face => face.source) : [];
  if (sources.some(source => consumedSources.has(source))) {
    throw new Error("The input body was consumed by an earlier operation. Reselect the inputs or restore the body.");
  }
  if (bodies.size === 1 && sources.every(source => bodyCreatorId(source) === source || bodies.values().next().value!.roles.has(source)))
    return bodies.keys().next().value!;
  if (bodies.size === 0) throw new Error(`Nothing exists to ${"operation" in feature ? feature.operation : feature.kind}.`);
  if ("operation" in feature) throw new Error("Choose a target body.");
  const owner = [...bodies.values()].find(
    (body) => sources.length && sources.every((id) => body.roles.has(id)),
  );
  if (!owner) throw new Error("Select inputs on one existing body. Their source may have been consumed.");
  return owner.id;
}

type BodyTransform = { delta: Vec3 } | { rotation: Omit<BodyRotation, "axis"> & { axis: BodyRotation["axis"] | Vec3 } } | { frame: PlaneFrame };

function transformBody(before: BodyState, transform: BodyTransform, featureId: string, copyId?: string): BodyState {
  if (!kernelAdapter) throw new Error("The transformation kernel is unavailable.");
  const shape = before.solid.wrapped;
  const hashes = getFaces(before.solid).map(face => getHashCode(face));
  const axes: Record<"X" | "Y" | "Z", Vec3> = { X: [1,0,0], Y: [0,1,0], Z: [0,0,1] };
  const result = "frame" in transform
    ? kernelAdapter.mirrorWithHistory(shape, transform.frame.origin, transform.frame.normal, hashes, HASH_CODE_MAX)
    : "rotation" in transform
      ? kernelAdapter.rotateWithHistory(shape, transform.rotation.angle * Math.PI / 180, hashes, HASH_CODE_MAX,
          typeof transform.rotation.axis === "string" ? axes[transform.rotation.axis] : transform.rotation.axis, transform.rotation.pivot)
      : kernelAdapter.translateWithHistory(shape, ...transform.delta, hashes, HASH_CODE_MAX);
  const solid = castShape(result.shape) as Solid;
  try {
    let roles = before.roles;
    for (const origin of before.roles.keys()) {
      roles = updateRoles(roles, origin, result.evolution);
    }
    // Preserve the original names for old references. New picks depend on
    // this move and inherit the same face lineage across edits and moves.
    const movedRoles = new Map<string, readonly number[]>();
    for (const [origin, originRoles] of roles) {
      for (const [role, successors] of originRoles) {
        const name = role.startsWith("moved:") ? role : "moved:" + JSON.stringify([origin, role]);
        movedRoles.set(name, successors);
      }
    }
    if (copyId) {
      return { id: copyId, solid, roles: new Map([[copyId, movedRoles]]) };
    }
    roles = new Map(roles).set(featureId, movedRoles);
    return { id: before.id, solid, roles };
  } catch (error) {
    solid.delete();
    throw error;
  }
}

function crossVector(a: Vec3, b: Vec3): Vec3 {
  return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
}

/** Mate outward normals and preserve the source centre's position along the target plane. */
function alignBody(bodies: ReadonlyMap<string, BodyState>, before: BodyState, alignment: FaceAlignment, featureId: string, copyId?: string) {
  const { source, destination, clearance } = alignment;
  if (!source || !destination) throw new Error("Pick a planar face on the moving body and one on the stationary body.");
  if (source.bodyId !== before.id || destination.bodyId === before.id) throw new Error("Choose faces on two different bodies.");
  const a = currentFacePlane(bodies, source);
  const b = currentFacePlane(bodies, destination);
  const opposed = scale(b.normal, -1);
  let axis = crossVector(a.normal, opposed);
  const sine = Math.hypot(...axis);
  const angle = Math.atan2(sine, dot(a.normal, opposed)) * 180 / Math.PI;
  if (sine < 1e-10) axis = crossVector(a.normal, Math.abs(a.normal[0]) < 0.8 ? [1,0,0] : [0,1,0]);
  const rotated = angle > 1e-8 ? transformBody(before, { rotation: { axis: unit(axis), pivot: a.origin, angle } }, featureId) : undefined;
  try {
    const gap = dot(b.origin, b.normal) + clearance - dot(a.origin, b.normal);
    return transformBody(rotated ?? before, { delta: scale(b.normal, gap) }, featureId, copyId);
  } finally { rotated?.solid.delete(); }
}

/** Find the first material along the drill axis from the positive-normal side.
 * A recessed post can start below the highest face of the enclosure. */
function drillStock(target: Solid, frame: PlaneFrame) {
  if (!rawKernel || !kernelAdapter) throw new Error("Geometry kernel is unavailable.");
  const { min, max } = extentAlongFrame(target, frame);
  const along = (z: number) => add(frame.origin, scale(frame.normal, z));
  using axis = line(along(min - 1), along(max + 1));
  const handle = (shape: Edge | Solid) => kernelAdapter!.shapeId(shape.wrapped) as ShapeHandle;
  const intervals = rawKernel.common(handle(axis), handle(target));
  let entry = -Infinity, thickness = 0;
  try {
    const edges = rawKernel.getSubShapes(intervals, "edge");
    try {
      for (const edge of edges) {
        const vertices = rawKernel.getSubShapes(edge, "vertex");
        try {
          const heights = vertices.map(vertex => {
            const { x, y, z } = rawKernel!.vertexPosition(vertex);
            return dot(add([x, y, z], scale(frame.origin, -1)), frame.normal);
          });
          const top = Math.max(...heights);
          if (top > entry) { entry = top; thickness = top - Math.min(...heights); }
        } finally { for (const v of vertices) rawKernel.release(v); }
      }
    } finally { for (const edge of edges) rawKernel.release(edge); }
  } finally { rawKernel.release(intervals); }
  if (!(thickness > 0)) throw new Error("The drill axis misses the target body.");
  return { entry, thickness };
}

function buildHoles(feature: KernelHoleFeature, target: BodyState, statuses: FeatureBuildStatus[], stockReadout: { holeStockThickness?: number }) {
  if (!kernelAdapter || !rawKernel) throw new Error("Geometry kernel is unavailable.");
  let previous = target;
  let index = 0;
  try {
    for (const { frame, key } of feature.centres) {
      index++;
      const stock = feature.seat || feature.end === "blind" ? drillStock(target.solid, frame) : undefined;
      const bottom = feature.end === "blind" ? stock!.entry - feature.depth : 0;
      if (feature.seat && stock) {
        stockReadout.holeStockThickness = Math.min(stockReadout.holeStockThickness ?? Infinity, stock.thickness);
        if (seatDepth(feature.seat, feature.diameter) >= stock.thickness - 1e-7)
          throw new Error(`The recess reaches the underside of the ${Number(stock.thickness.toFixed(3))} mm stock.`);
      }
      // Extend the top past the stock so a sloping entry surface is fully opened.
      const height = feature.end === "blind" ? extentAlongFrame(target.solid, frame).max + 1 - bottom : feature.depth;
      const params: ExtrudeParams = {
        regions: [{ outer: { kind: "circle", center: [0, 0], radius: feature.diameter / 2 }, holes: [] }],
        frame, end: feature.end, height, startOffset: bottom,
      };
      const cutter: KernelExtrudeFeature = { kind: "extrude", operation: "cut", params,
        featureId: feature.featureId, cacheKey: feature.cacheKey, targetBodyId: target.id };
      const { body } = evaluateBody(cutter, target.id, new Map([[target.id, previous]]), statuses, key + "/");
      if (previous !== target) previous.solid.delete();
      previous = body;
      if (feature.seat && stock) {
        const seat = feature.seat, depth = seatDepth(seat, feature.diameter);
        const radial = seat.diameter / 2;
        const top = extentAlongFrame(target.solid, frame).max - stock.entry + 1;
        const lowerRadius = seat.kind === "counterbore" ? radial : feature.diameter / 2;
        // Revolve the meridian around local Y, aligned to the drill normal.
        const params: RevolveParams = {
          frame: { origin: add(frame.origin, scale(frame.normal, stock.entry)), xAxis: frame.xAxis,
            yAxis: frame.normal, normal: scale(frame.yAxis, -1) },
          axis: { at: [0,0], direction: [0,1] }, angle: 360, direction: "ccw",
          regions: [{ outer: { kind: "polygon", points: [[0,-depth],[lowerRadius,-depth],
            ...(seat.kind === "countersink" ? [[radial,0] as const] : []),[radial,top],[0,top]] }, holes: [] }],
        };
        const cut = evaluateBody({ ...cutter, kind: "revolve", params }, target.id,
          new Map([[target.id, previous]]), statuses, key + "/seat/");
        previous.solid.delete();
        previous = cut.body;
      }
      const handle = kernelAdapter.shapeId(previous.solid.wrapped) as ShapeHandle;
      if (rawKernel.subShapeCount(handle, "solid") !== 1 || !isValid(previous.solid)) throw new Error("The hole must leave one valid target body.");
    }
    return previous;
  } catch (error) {
    if (previous !== target) previous.solid.delete();
    throw new Error(`Hole centre ${index}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

interface PlacedCut {
  limits?: CutLimits;
  params: ExtrudeParams;
  rolePrefix: string;
}

type ResolvedPattern = KernelPatternFeature & { rotationDirection?: Vec3 };

function modelEdgeLine(body: BodyState | undefined, ref: EdgeRef, statuses: FeatureBuildStatus[]) {
  if (!body || ref.faces.some(face => statuses.some(step => step.featureId === bodyCreatorId(face.source) && step.status !== "ok")))
    throw new Error("The axis source is unavailable. Restore it or reselect a straight edge.");
  const resolved = resolveEdgeOnSolid(body.solid, body.roles, ref);
  if ("broken" in resolved) throw new Error("The axis edge is missing or ambiguous. Reselect a straight edge.");
  try {
    if (getCurveType(resolved.edge) !== "LINE") throw new Error("The axis needs a straight edge. Reselect its edge.");
    const start = curvePointAt(resolved.edge, 0), end = curvePointAt(resolved.edge, 1);
    return [[...start], [...end]] as [Vec3, Vec3];
  } finally { resolved.edge.delete(); }
}

/** Resolve only the recorded role on its owning body. A diameter edit may change
 * the radius, while removing a bore must never retarget the outer cylinder. */
function cylinderAxisLine(body: BodyState | undefined, ref: TopoRef): [Vec3, Vec3] {
  const hashes = body?.roles.get(ref.source)?.get(ref.role);
  if (body && hashes?.length) {
    const faces = getFaces(body.solid);
    const matches = faces.filter(face => hashes.includes(getHashCode(face)) && faceGeomType(face) === "CYLINDRE");
    const face = matches.length === 1 ? matches[0] : undefined;
    if (face && (ref.hint.radialSign === undefined || cylinderHint(face).radialSign === ref.hint.radialSign)) {
      const axis = faceAxis(face);
      if (axis) {
        const [lo, hi] = faceAxialExtent(face, axis);
        if (hi - lo > 1e-8) return [add(axis.origin, scale(axis.direction, lo)), add(axis.origin, scale(axis.direction, hi))];
      }
    }
  }
  throw new Error("The cylindrical axis face is missing or ambiguous. Reselect a cylindrical face.");
}

function datumAxisLine(id: string, statuses: FeatureBuildStatus[]) {
  const endpoints = statuses.find(step => step.featureId === id && step.status === "ok")?.axis;
  if (!endpoints) throw new Error("The datum axis is unavailable. Restore its source or choose another axis.");
  const [origin, end] = endpoints;
  return { origin, direction: unit(add(end, scale(origin, -1))) };
}

function resolvePatternAxis(feature: KernelPatternFeature, statuses: FeatureBuildStatus[]): ResolvedPattern {
  const circular = feature.circular;
  if (!circular?.datumAxisId) return feature;
  const { origin, direction } = datumAxisLine(circular.datumAxisId, statuses);
  return { ...feature, circular: { ...circular, pivot: origin }, rotationDirection: direction };
}

function patternFrame(feature: ResolvedPattern, frame: PlaneFrame, index: number): PlaneFrame {
  const axes: Record<BodyRotation["axis"], Vec3> = { X: [1,0,0], Y: [0,1,0], Z: [0,0,1] };
  const direction = feature.rotationDirection ?? axes[feature.axis];
  const circular = feature.circular;
  if (!circular) return { ...frame, origin: add(frame.origin, scale(direction, index * feature.pitch)) };
  const intervals = Math.abs(circular.sweep) === 360 ? feature.count : feature.count - 1;
  const angle = index * circular.sweep * Math.PI / (180 * intervals);
  const turn = (vector: Vec3) => rotateAboutAxis(vector, [0, 0, 0], direction, angle);
  return { origin: rotateAboutAxis(frame.origin, circular.pivot, direction, angle),
    normal: turn(frame.normal), xAxis: turn(frame.xAxis), yAxis: turn(frame.yAxis) };
}

function reflectedCutFrame(plane: PlaneFrame, frame: PlaneFrame): PlaneFrame {
  const reflect = (v: Vec3) => add(v, scale(plane.normal, -2 * dot(v, plane.normal)));
  const xAxis = reflect(frame.xAxis), yAxis = reflect(frame.yAxis);
  // The reflected in-plane axes reverse handedness. Their cross product reverses local Z.
  return { xAxis, yAxis, normal: crossVector(xAxis, yAxis),
    origin: add(plane.origin, reflect(add(frame.origin, scale(plane.origin, -1)))) };
}

function repeatCuts(feature: ResolvedPattern | KernelMirrorFeature, sources: PlacedCut[],
  target: BodyState, statuses: FeatureBuildStatus[]): { body: BodyState; cuts: PlacedCut[] } {
  const isPattern = feature.kind === "pattern";
  const issue = isPattern && patternParameterError(feature);
  if (issue) throw new Error(issue);
  const count = isPattern ? feature.count : 1;
  // A pattern's seed is already in the target but belongs to its layout when mirrored later.
  const cuts = isPattern ? [...sources] : [];
  let previous = target;
  let index = isPattern ? 1 : 0;
  let member = 0;
  try {
    for (; index < count; index++) {
      if (isPattern && feature.skippedInstances?.includes(index + 1)) continue;
      for (const [i, source] of sources.entries()) {
        member = i;
        const frame = source.params.frame ?? worldPlaneFrame("XY");
        let params: ExtrudeParams = { ...source.params, frame: isPattern ? patternFrame(feature, frame, index) : reflectedCutFrame(feature.frame, frame) };
        let limits = source.limits;
        if (limits?.end) {
          if (!isPattern) limits = { ...limits, localStart: -limits.localStart };
          params = limitedExtrusion(params, limits, true);
        } else if (!isPattern && params.end !== "throughAll") {
          // Map the whole blind interval onto the reversed local Z axis.
          params.startOffset = -(params.startOffset ?? 0) - (params.symmetric ? 0 : params.height);
        }
        const rolePrefix = isPattern ? `instance-${index + 1}/${source.rolePrefix}` : source.rolePrefix;
        const replay: KernelExtrudeFeature = { kind: "extrude", operation: "cut", params,
          featureId: feature.featureId, cacheKey: feature.cacheKey, targetBodyId: target.id };
        const { body } = evaluateBody(replay, target.id, new Map([[target.id, previous]]), statuses, rolePrefix);
        if (previous !== target) previous.solid.delete();
        previous = body;
        cuts.push({ params, rolePrefix, limits });
      }
    }
    // A preview or cache entry owns its shape, even if every copy was skipped.
    if (previous === target) previous = transformBody(target, { delta: [0, 0, 0] }, feature.featureId);
    return { body: previous, cuts };
  } catch (error) {
    if (previous !== target) previous.solid.delete();
    const label = isPattern ? `Cut instance ${index + 1} of ${count}` : "Mirrored cut";
    const which = sources.length > 1 ? ` · cut ${member + 1} of ${sources.length}` : "";
    throw new Error(`${label}${which}: ${errorMessage(error)}`, { cause: error });
  }
}

function buildBodyPattern(feature: ResolvedPattern, source: BodyState): BodyState[] {
  const error = patternParameterError(feature);
  if (error) throw new Error(error);
  const copies: BodyState[] = [];
  const axis = { X: 0, Y: 1, Z: 2 }[feature.axis];
  try {
    for (const { id, column, row } of patternInstances({ ...feature, id: feature.featureId })) {
      if (feature.circular) {
        const { pivot, sweep } = feature.circular;
        const intervals = Math.abs(sweep) === 360 ? feature.count : feature.count - 1;
        const rotation = { axis: feature.rotationDirection ?? feature.axis, pivot, angle: column * sweep / intervals };
        copies.push(transformBody(source, { rotation }, feature.featureId, id));
        continue;
      }
      const delta: [number, number, number] = [0, 0, 0];
      delta[axis] = column * feature.pitch;
      if (feature.secondDirection) {
        const secondAxis = { X: 0, Y: 1, Z: 2 }[feature.secondDirection.axis];
        delta[secondAxis] = row * feature.secondDirection.pitch;
      }
      copies.push(transformBody(source, { delta }, feature.featureId, id));
    }
    return copies;
  } catch (error) {
    for (const copy of copies) copy.solid.delete();
    throw error;
  }
}

let inspection: { forRebuild?: boolean; id: number; source: string; catalog: ReturnType<typeof readStepParts> } | undefined;

/** Same-domain unification can remove a redundant seam in a vendor solid.
 * Accept a repair only when it preserves the solid's volume and envelope. */
function copyPlacedSolid(kernel: OcctKernel, handle: ShapeHandle, name: string) {
  if (kernel.isValid(handle)) return kernel.copy(handle);
  const repaired = kernel.unifySameDomain(handle);
  try {
    const volume = kernel.getVolume(handle);
    const before = kernel.getBoundingBox(handle), after = kernel.getBoundingBox(repaired);
    const axes = ["xmin", "ymin", "zmin", "xmax", "ymax", "zmax"] as const;
    if (kernel.getShapeType(repaired) === "solid" && kernel.isValid(repaired) &&
        Math.abs(kernel.getVolume(repaired) - volume) <= Math.max(1e-8, Math.abs(volume) * 1e-6) &&
        axes.every(axis => Math.abs(before[axis] - after[axis]) <= 1e-5)) return repaired;
    throw new Error(`${name} failed its B-rep validity check.`);
  } catch (error) {
    kernel.release(repaired);
    throw error;
  }
}

function importPlacedBodies(id: string, source: string, keys: string[], multi: boolean, progress?: (message: string) => void): BodyState[] {
  if (!rawKernel || !kernelAdapter) throw new Error("The STEP reader is unavailable.");
  const cached = inspection?.source === source ? inspection.catalog : undefined;
  if (keys.length > 2) progress?.("Reading STEP solids…");
  const catalog = cached ?? readStepParts(rawKernel, source);
  const bodies: BodyState[] = [];
  try {
    const parts = new Map(catalog.parts.map(part => [part.key, part]));
    for (const [index, key] of keys.entries()) {
      if (keys.length > 2 && index % 8 === 0) progress?.(`Preparing STEP solid ${index + 1} of ${keys.length}…`);
      const handle = catalog.shapes.get(key);
      if (handle === undefined) throw new Error("The selected solid is missing from the embedded STEP file.");
      const part = parts.get(key)!;
      const solid = castShape(kernelAdapter.adoptShape(copyPlacedSolid(rawKernel, handle, part.name))) as Solid;
      const bodyId = multi ? importedBodyId(id, key) : id;
      const roles = new Map<string, ReadonlyMap<string, readonly number[]>>();
      bodies.push({ id: bodyId, unchangedImport: id, solid, roles, importedColor: part.color });
      roles.set(bodyId, assignRoles(solid, "stepImport"));
    }
    return bodies;
  } catch (error) {
    for (const body of bodies) body.solid.delete();
    throw error;
  } finally {
    if (!cached) catalog.dispose();
    else if (inspection?.forRebuild) { catalog.dispose(); inspection = undefined; }
  }
}

function importStepBody(id: string, source: string, partKey?: string): BodyState {
  if (!rawKernel || !kernelAdapter) throw new Error("The STEP reader is unavailable.");
  if (!source.trimStart().startsWith("ISO-10303-21;")) throw new Error("This file is not a STEP Part 21 document.");
  if (partKey) return importPlacedBodies(id, source, [partKey], false)[0]!;
  using document = rawKernel.importXCAFFromSTEP(source);
  const roots = document.getRoots();
  if (roots.length !== 1) {
    let count = 0;
    for (const root of roots) {
      const { shapeHandle } = document.getLabelInfo(root);
      if (shapeHandle === null) continue;
      try { count += rawKernel.subShapeCount(shapeHandle, "solid"); }
      finally { rawKernel.release(shapeHandle); }
    }
    throw new Error(`Import one solid per STEP file. This file contains ${count} solids across ${roots.length} roots.`);
  }
  const label = document.getLabelInfo(roots[0]!);
  const handle = label.shapeHandle;
  if (handle === null) throw new Error("The STEP part has no solid geometry.");
  using imported = castShape(kernelAdapter.adoptShape(handle));
  // Assemblies can wrap a single valid solid in a compound. Its cached
  // subshapes belong to imported and are released with their parent.
  const solids = isSolid(imported) ? [imported] : getSolids(imported);
  if (solids.length !== 1) throw new Error(`Import one solid per STEP file. This file contains ${solids.length} solids.`);
  const part = solids[0]!;
  if (part !== imported) {
    const partHandle = kernelAdapter.shapeId(part.wrapped) as ShapeHandle;
    for (const kind of ["face", "edge", "vertex"] as const) {
      if (rawKernel.subShapeCount(handle, kind) !== rawKernel.subShapeCount(partHandle, kind))
        throw new Error("This STEP file includes geometry outside its solid. Export the solid by itself.");
    }
  }
  if (!isValid(part)) throw new Error("The imported STEP solid failed its B-rep validity check.");
  const solid = unwrap(clone(part));
  try {
    const importedColor = label.hasColor
      ? stepColor(label.color)
      : undefined;
    return { id, solid, importedColor, roles: new Map([[id, assignRoles(solid, "stepImport")]]) };
  } catch (error) {
    solid.delete();
    throw error;
  }
}

function resolvedRevolve(params: KernelRevolveFeature["params"], bodies: ReadonlyMap<string, BodyState>, statuses: FeatureBuildStatus[]) {
  const ref = params.axis;
  if ("at" in ref) return { params: { ...params, axis: ref } };
  const endpoints = ref.kind === "edge" ? modelEdgeLine(bodies.get(ref.bodyId), ref.edge, statuses)
    : statuses.find(step => step.featureId === ref.featureId && step.status === "ok")?.axis;
  if (!endpoints) throw new Error("The revolve datum axis is unavailable. Re-pick the axis.");
  const frame = params.frame ?? worldPlaneFrame("XY");
  const relative = add(endpoints[0], scale(frame.origin, -1));
  const direction = unit(add(endpoints[1], scale(endpoints[0], -1)));
  const at: Vec2 = [dot(relative, frame.xAxis), dot(relative, frame.yAxis)];
  const along: Vec2 = [dot(direction, frame.xAxis), dot(direction, frame.yAxis)];
  const axis = { at, direction: along };
  const z = dot(relative, frame.normal), dz = dot(direction, frame.normal);
  const spatial = Math.abs(z) > 1e-7 || Math.abs(dz) > 1e-7;
  if (!spatial) {
    const issue = revolveProfileError(params.regions, axis);
    if (issue) throw new Error(issue);
  }
  return { params: { ...params, axis }, spatial: spatial ? { z, dz } : undefined, endpoints };
}

function evaluateBody(
  feature: Exclude<KernelFeature, KernelDatumAxis | KernelSeamFeature | KernelHoleFeature | KernelSplitFeature | KernelPatternFeature>,
  id: string,
  bodies: ReadonlyMap<string, BodyState>,
  statuses: FeatureBuildStatus[],
  rolePrefix?: string,
): { body: BodyState; diff?: BodyDiff | null; axis?: [Vec3, Vec3] } {
  const before = bodies.get(id);
  if (feature.kind === "stepImport") return { body: importStepBody(id, feature.source, feature.partKey) };
  if (feature.kind === "mirror") {
    if (!before) throw new Error("The body to mirror is unavailable.");
    return { body: transformBody(before, { frame: feature.frame }, feature.featureId, feature.featureId) };
  }
  if (feature.kind === "move") {
    if (!before || !kernelAdapter) throw new Error("The body to move is unavailable.");
    if (feature.alignment) return { body: alignBody(bodies, before, feature.alignment, feature.featureId, feature.copy ? copyOutputId(feature.featureId) : undefined) };
    return { body: transformBody(before, feature.rotation ? { rotation: feature.rotation } : { delta: feature.delta }, feature.featureId, feature.copy ? copyOutputId(feature.featureId) : undefined) };
  }
  if (!("operation" in feature)) {
    if (!before) throw new Error(`Nothing exists to ${feature.kind}.`);
    const { solid, roles } = before;
    const next =
      feature.kind === "shell"
        ? buildShellFeature(feature, before, statuses)
        : feature.kind === "offsetFace"
          ? buildOffsetFaceFeature(feature, before, statuses)
          : buildEdgeBlendFeature(feature, solid, roles, statuses);
    return {
      body: { id, ...next },
      diff:
        feature.preview && feature.kind === "offsetFace"
          ? buildOffsetDiff(solid, next.solid)
          : null,
    };
  }
  if (
    feature.kind === "extrude" &&
    feature.params.end === "throughAll" &&
    feature.operation !== "cut"
  )
    throw new Error("Through-all is only available for a cut extrude.");
  // The prefix owns a Combine tool. Sketch booleans own their temporary tools.
  const existingTool = feature.kind === "combine" ? bodies.get(feature.toolBodyId) : undefined;
  const turnInput = feature.kind === "revolve" ? resolvedRevolve(feature.params, bodies, statuses) : undefined;
  const tool = feature.kind === "combine" ? existingTool!.solid :
    feature.kind === "extrude"
      ? buildSolid(feature.params, before?.solid ?? null)
      : buildRevolveSolid(turnInput!.params, turnInput!.spatial);
  let resultSolid: Solid | undefined;
  let retained: Solid | undefined;
  try {
    // Newly exposed tool faces belong to Combine on the target. Existing references
    // to the original tool must continue to resolve only on that separate body.
    const toolFaceRoles = existingTool
      ? new Map([...existingTool.roles].flatMap(([origin, roles]) =>
          [...roles].map(([role, hashes]) => [JSON.stringify([origin, role]), hashes] as const)))
      : assignRoles(tool, feature.kind);
    const newRoles = rolePrefix ? new Map([...toolFaceRoles].map(([key, hashes]) => [rolePrefix + key, hashes])) : toolFaceRoles;
    const toolRoles: RoleTable = new Map([[feature.featureId, newRoles]]);
    if (feature.operation === "new") {
      retained = tool;
      const turn =
        turnInput && !turnInput.spatial && turnInput.params.angle === 360
          ? { params: turnInput.params, tools: [] }
          : undefined;
      const prism =
        feature.kind === "extrude"
          ? { source: { id: feature.featureId, params: feature.params }, tools: [] }
          : undefined;
      return { body: { id, solid: tool, roles: toolRoles, turn, prism }, axis: turnInput?.endpoints };
    }
    if (!before) throw new Error(`Nothing exists to ${feature.operation}.`);
    const base = before.solid;
    const result = unwrap(
      feature.operation === "cut"
        ? cutWithEvolution(base, tool)
        : feature.operation === "intersect"
          ? intersectWithEvolution(base, tool)
          : fuseWithEvolution(base, tool),
    );
    resultSolid = result.shape as Solid;
    if (feature.kind !== "combine" && feature.operation === "join" && getSolids(resultSolid).length !== 1)
      throw new Error("Join must produce one connected body. Make the profile meet the target or choose New body.");
    if (feature.kind === "combine") {
      const count = getSolids(resultSolid).length;
      if (count === 0) throw new Error(feature.operation === "intersect"
        ? "The bodies have no solid overlap." : "Combine would leave an empty target.");
      if (count !== 1) throw new Error("Combine must produce one connected target body.");
      if (!isValid(resultSolid)) throw new Error("Combine produced an invalid solid.");
    }
    if (
      feature.operation === "cut" &&
      (isEmpty(resultSolid) ||
        unwrap(measureVolume(resultSolid)) >= unwrap(measureVolume(base)) - 1e-7)
    )
      throw new Error("The cutter does not intersect the body.");
    if (
      feature.operation === "intersect" &&
      (isEmpty(resultSolid) || unwrap(measureVolume(resultSolid)) <= 1e-9)
    )
      throw new Error("The intersection is empty.");
    const priorInstances = rolePrefix ? before.roles.get(feature.featureId) : undefined;
    let roles: RoleTable = new Map(before.roles).set(feature.featureId, priorInstances ? new Map([...priorInstances, ...newRoles]) : newRoles);
    for (const origin of [...roles.keys()]) roles = updateRoles(roles, origin, result.evolution);
    roles = adoptUntrackedFaces(resultSolid, tool, feature.featureId, toolRoles, roles);
    const diff = feature.preview
      ? buildBooleanDiff(base, tool, resultSolid, feature.operation)
      : null;
    retained = resultSolid;
    const turn = before.turn && feature.kind === "extrude" &&
      (feature.operation === "cut" || feature.operation === "join")
      ? { params: before.turn.params, tools: [...before.turn.tools, { operation: feature.operation, params: feature.params }] } : undefined;
    const prism =
      before.prism &&
      feature.kind === "extrude" &&
      (feature.operation === "cut" || feature.operation === "join")
        ? {
            source: before.prism.source,
            tools: [
              ...before.prism.tools,
              { id: feature.featureId, operation: feature.operation, params: feature.params },
            ],
          }
        : undefined;
    return { body: { id, solid: resultSolid, roles, turn, prism }, diff, axis: turnInput?.endpoints };
  } finally {
    if (!existingTool && retained !== tool) tool.delete();
    if (resultSolid && retained !== resultSolid) resultSolid.delete();
  }
}

/** Each group is built atomically; the cache takes ownership only after all
 * groups have succeeded. Bodies in a group share a real profile edge. */
function buildProfileBodies(feature: KernelExtrudeFeature): BodyState[] {
  const built: BodyState[] = [];
  try {
    for (const output of feature.outputs!) {
      const regions = output.regions.map(i => feature.params.regions[i]!);
      const params = { ...feature.params, regions };
      const solid = buildSolid(params, null);
      const body = {
        id: output.id,
        solid,
        prism: { source: { id: output.id, params }, tools: [] },
        roles: new Map<string, ReadonlyMap<string, readonly number[]>>(),
      };
      built.push(body);
      body.roles.set(output.id, assignRoles(solid, "extrude"));
    }
    return built;
  } catch (error) {
    for (const body of built) body.solid.delete();
    throw error;
  }
}

/** Intersect with complementary infinite half-spaces. The plane normal names
 * the halves independently of OCCT enumeration or their relative volumes. */
function splitBody(feature: KernelSplitFeature, target: BodyState, { origin, normal }: PlaneFrame): BodyState[] {
  if (!rawKernel || !kernelAdapter) throw new Error("The kernel is not ready.");
  const faces = getFaces(target.solid).map(face => getHashCode(face));
  const outputs: BodyState[] = [];
  try {
    for (const side of ["positive", "negative"] as const) {
      const [x, y, z] = side === "positive" ? normal : scale(normal, -1);
      const handle = rawKernel.halfSpace({ x: origin[0], y: origin[1], z: origin[2] }, { x, y, z });
      using half = castShape(kernelAdapter.adoptShape(handle));
      const result = kernelAdapter.intersectWithHistory(target.solid.wrapped, half.wrapped, faces, HASH_CODE_MAX);
      const solid = castShape(result.shape) as Solid;
      const id = splitOutputId(feature.featureId, side);
      const roles = new Map<string, ReadonlyMap<string, readonly number[]>>();
      outputs.push({ id, solid, roles });
      const count = getSolids(solid).length;
      if (!count || Math.abs(unwrap(measureVolume(solid))) < 1e-8)
        throw new Error("Choose a plane that passes through the interior of the body.");
      if (count !== 1 || !isValid(solid)) throw new Error("The split must leave one valid solid on each side.");
      const named = new Map<string, readonly number[]>();
      for (const source of target.roles.keys()) {
        const evolved = updateRoles(target.roles, source, result.evolution).get(source);
        for (const [role, hashes] of evolved ?? []) named.set(JSON.stringify([source, role]), hashes);
      }
      const section = (getFaces(solid) as Parameters<typeof captureHint>[0][]).filter(face => {
        const hint = captureHint(face);
        return hint.surfaceType === "PLANE" && hint.normal && hint.centroid &&
          Math.abs(dot(hint.normal, normal)) > 1 - 1e-7 &&
          Math.abs(dot(hint.centroid, normal) - dot(origin, normal)) < 1e-7;
      });
      named.set("split:section", section.map(face => getHashCode(face)));
      roles.set(id, named);
    }
    return outputs;
  } catch (error) {
    for (const output of outputs) output.solid.delete();
    throw error;
  }
}

/** Export and whole-part measurements use a compound without fusing the bodies. */
function withPrefixShape<T>(entry: PrefixEntry, read: (solid: Shape3D, roles: RoleTable) => T): T {
  if (entry.bodies.size === 1) return read(entry.changed.solid, entry.changed.roles);
  const bodies = [...entry.bodies.values()];
  const part = compound(bodies.map((body) => body.solid));
  try {
    return read(part, new Map(bodies.flatMap((body) => [...body.roles])));
  } finally {
    part.delete();
  }
}

function buildFeatures(features: KernelFeature[], progress?: (message: string) => void, timings?: MeshTimings, cache?: ImportDisplayCache, importId?: string): {
  bodies: RenderedBody[];
  features: FeatureBuildStatus[];
} {
  lastPreview?.solid.delete();
  lastPreview = null;
  const statuses: FeatureBuildStatus[] = [];
  const cutSources = new Map<string, { bodyId: string; cuts: PlacedCut[]; originalId?: string }>();
  let bodies: ReadonlyMap<string, BodyState> = new Map();
  const protectedKeys = new Set<string>();
  const temporary: Solid[] = [];
  let consumedSources: ReadonlyMap<string, "combine" | "split"> = new Map();
  let cacheInvalid = false;
  let preview = false;
  let previewDiff: { id: string; value: BodyDiff } | undefined;
  try {
    for (let feature of features) {
      const started = performance.now();
      preview ||= !!feature.preview;
      const cached = preview || cacheInvalid ? undefined : solidCache.get(feature.cacheKey);
      const stockReadout: { holeStockThickness?: number } = {};
      try {
        if (feature.kind === "datumAxis") {
          const body = bodies.get(feature.targetBodyId);
          const axis = feature.face ? cylinderAxisLine(body, feature.face) : modelEdgeLine(body, feature.edge, statuses);
          statuses.push({ featureId: feature.featureId, buildKey: feature.cacheKey, status: "ok", cached: false,
            elapsedMs: performance.now() - started, axis });
          continue;
        }
        let entry = cached;
        if (!entry) {
          let limits: CutLimits | undefined;
          if (feature.kind === "extrude" && (feature.limit || feature.startLimit)) {
            limits = cutLimits(feature, bodies);
            feature = { ...feature, params: limitedExtrusion(feature.params, limits, false) };
          }
          const id = targetBodyId(feature, bodies, consumedSources);
          let created: BodyState[] | undefined;
          let splitFrame: PlaneFrame | undefined;
          let axis: [Vec3, Vec3] | undefined;
          let cuts: PlacedCut[] | undefined;
          let body: BodyState;
          let diff: BodyDiff | null | undefined;
          if (feature.kind === "stepImport" && feature.partKeys) {
            created = importPlacedBodies(id, feature.source, feature.partKeys, true, progress);
            body = created[0]!;
          } else if (feature.kind === "seam") {
            created = buildSeam(feature, bodies);
            body = created[0]!;
          } else if (feature.kind === "hole") {
            const target = bodies.get(id)!;
            body = buildHoles(feature, target, statuses, stockReadout);
            if (feature.preview) diff = buildOffsetDiff(target.solid, body.solid);
          } else if ((feature.kind === "pattern" || feature.kind === "mirror") && feature.cutFeatureId) {
            const source = cutSources.get(feature.cutFeatureId);
            if (!source || source.bodyId !== id) throw new Error("Restore the source cut on this body before repeating it.");
            const target = bodies.get(id)!;
            let seeds = source.cuts;
            if (feature.kind === "pattern" && feature.includeOriginalCut) {
              const original = source.originalId && cutSources.get(source.originalId);
              if (!original || original.bodyId !== id) throw new Error("Restore the mirrored cut and its original on this body.");
              seeds = [...seeds, ...original.cuts.map(c => ({ ...c, rolePrefix: "original/" + c.rolePrefix }))];
            }
            ({ body, cuts } = repeatCuts(feature.kind === "pattern" ? resolvePatternAxis(feature, statuses) : feature, seeds, target, statuses));
            if (feature.preview) diff = buildOffsetDiff(target.solid, body.solid);
          } else if (feature.kind === "pattern") {
            const seed = bodies.get(id)!;
            created = buildBodyPattern(resolvePatternAxis(feature, statuses), seed);
            body = created[0] ?? seed;
          } else if (feature.kind === "split") {
            if ("frame" in feature.plane) splitFrame = feature.plane.frame;
            else {
              const { origin, normal } = currentFacePlane(bodies, feature.plane);
              splitFrame = frameFromNormalAndOrigin(normal, origin) ?? undefined;
            }
            if (!splitFrame) throw new Error("Choose a planar splitting face.");
            created = splitBody(feature, bodies.get(id)!, splitFrame);
            body = created[0]!;
          } else if (feature.kind === "extrude" && feature.operation === "new" && feature.outputs?.length) {
            created = buildProfileBodies(feature);
            body = created[0]!;
          } else {
            ({ body, diff, axis } = evaluateBody(feature, id, bodies, statuses));
          }
          if (diff) previewDiff = { id, value: diff };
          const next = new Map(bodies);
          for (const output of created ?? [body]) next.set(output.id, output);
          if (feature.kind === "split" || (feature.kind === "combine" && !feature.keepTool)) {
            const tool = bodies.get(feature.kind === "split" ? feature.targetBodyId : feature.toolBodyId)!;
            const consumed = new Map(consumedSources);
            for (const source of [tool.id, ...tool.roles.keys()]) consumed.set(source, feature.kind);
            consumedSources = consumed;
            next.delete(tool.id);
          }
          if (feature.kind === "extrude" && feature.operation === "cut") {
            cuts = [{ params: feature.params, rolePrefix: "", limits }];
          }
          entry = { ...stockReadout, extrudeStart: feature.kind === "extrude" && feature.startLimit ? feature.params.startOffset : undefined, cuts, changed: body, bodies: next, consumedSources, created, splitFrame, axis };
          if (preview || cacheInvalid) temporary.push(...(created ?? [body]).map(output => output.solid));
          else solidCache.set(feature.cacheKey, entry);
        }
        if (entry.cuts) cutSources.set(feature.featureId, { bodyId: entry.changed.id, cuts: entry.cuts,
          originalId: feature.kind === "mirror" ? feature.cutFeatureId : undefined });
        bodies = entry.bodies;
        consumedSources = entry.consumedSources;
        protectedKeys.add(feature.cacheKey);
        statuses.push({
          featureId: feature.featureId,
          bodyId: entry.changed.id,
          holeStockThickness: entry.holeStockThickness, extrudeStart: entry.extrudeStart,
          ...(entry.axis && { axis: entry.axis }),
          ...(entry.splitFrame && { splitFrame: entry.splitFrame }),
          ...(feature.kind === "stepImport" && { importedColor: entry.changed.importedColor,
            importedColors: Object.fromEntries((entry.created ?? []).flatMap(b => b.importedColor ? [[b.id, b.importedColor]] : [])) }),
          status: "ok",
          cached: !!cached,
          elapsedMs: performance.now() - started,
          drawingKey: feature.cacheKey,
          buildKey: feature.cacheKey,
          ...((feature.kind === "split" || (feature.kind === "combine" && !feature.keepTool)) && { consumedSources: [...consumedSources.keys()] }),
        });
        if (feature.preview && feature.featureId === features.at(-1)?.featureId)
          lastPreview = { key: feature.cacheKey, solid: entry.created && entry.created.length > 1
            ? compound(entry.created.map(output => output.solid)) : entry.changed.solid };
      } catch (error) {
        // An axis only reads its input solid. Keep that solid measurable for edge repair.
        if (feature.kind !== "datumAxis") cacheInvalid = true;
        statuses.push({
          featureId: feature.featureId,
          status: "error",
          cached: false,
          elapsedMs: performance.now() - started,
          buildKey: feature.cacheKey,
          message: errorMessage(error),
          ...stockReadout,
          ...(error instanceof UnresolvedInputs ? error.inputs : {}),
        });
      }
    }
    const rendered = [...bodies.values()].map((body, index) => {
      if (index % 8 === 0) progress?.(`Drawing solid ${index + 1} of ${bodies.size}…`);
      const eligible = cache && body.unchangedImport === importId;
      const stored = eligible ? cache.get(body.id) : undefined;
      const mesh = stored ?? meshSolid(body.solid, body.roles, timings);
      if (eligible && !stored) cache.put(body.id, mesh);
      if (previewDiff?.id === body.id) mesh.diff = previewDiff.value;
      return { id: body.id, mesh };
    });
    if (cacheInvalid) {
      for (const status of statuses) delete status.drawingKey;
      solidCache.clear();
    } else solidCache.trim(protectedKeys);
    return { bodies: rendered, features: statuses };
  } finally {
    for (const solid of temporary) if (solid !== lastPreview?.solid) solid.delete();
  }
}

/**
 * Name boolean-result faces that the kernel's history did not track.
 *
 * `updateRoles` only follows hashes the kernel reports as modified. Generated
 * faces (a cut's hole wall, a joined cylinder that keeps only its exposed
 * length, the bottom disk of a pin filling a hole) are absent from that record,
 * so they would otherwise be anonymous: no stable `TopoRef`, no edge/face
 * highlight for the feature that created them. Match each anonymous result face
 * to the tool face it lies on and adopt that tool face's role.
 */
function adoptUntrackedFaces(
  result: Solid,
  tool: Solid,
  featureId: string,
  toolRoles: RoleTable,
  roles: RoleTable,
): RoleTable {
  const claimed = new Set<number>();
  for (const originRoles of roles.values()) {
    for (const hashes of originRoles.values()) {
      for (const hash of hashes) claimed.add(hash);
    }
  }
  const unclaimed = getFaces(result).filter(
    (face) => !claimed.has(getHashCode(face)),
  );
  if (unclaimed.length === 0) return roles;

  const toolRolesForFeature = toolRoles.get(featureId);
  if (!toolRolesForFeature) return roles;
  const roleByHash = new Map<number, string>();
  for (const [role, hashes] of toolRolesForFeature) {
    for (const hash of hashes) roleByHash.set(hash, role);
  }
  const toolFaces: Array<{
    face: Parameters<typeof captureHint>[0];
    role: string;
    hint: ReturnType<typeof captureHint>;
  }> = [];
  for (const face of getFaces(tool)) {
    const role = roleByHash.get(getHashCode(face));
    if (!role) continue;
    const typed = face as Parameters<typeof captureHint>[0];
    toolFaces.push({ face: typed, role, hint: captureHint(typed) });
  }
  if (toolFaces.length === 0) return roles;

  const adopted: Array<[string, number]> = [];
  for (const face of unclaimed) {
    const typed = face as Parameters<typeof captureHint>[0];
    const points = sampleFacePoints(typed);
    if (points.length === 0) continue;
    const resultHint = captureHint(typed);
    let best: { role: string; hits: number; score: number } | null = null;
    for (const candidate of toolFaces) {
      let hits = 0;
      let distance = 0;
      for (const point of points) {
        try {
          const projection = projectPointOnFace(candidate.face, point);
          if (!projection.ok || projection.value.distance > 0.05) continue;
          const where = classifyPointOnFace(candidate.face, point, 0.05);
          if (where === "out") continue;
          hits += 1;
          distance += projection.value.distance;
        } catch {
          // An analytic projection can fail on exotic surfaces; skip the point.
        }
      }
      if (hits === 0) continue;
      const sameNormal =
        resultHint.normal && candidate.hint.normal
          ? resultHint.normal[0] * candidate.hint.normal[0] +
              resultHint.normal[1] * candidate.hint.normal[1] +
              resultHint.normal[2] * candidate.hint.normal[2] >
            0.9
          : false;
      const score =
        hits +
        (sameNormal ? 1 : 0) -
        distance / Math.max(points.length, 1) / 10;
      if (!best || score > best.score) {
        best = { role: candidate.role, hits, score };
      }
    }
    if (best) adopted.push([best.role, getHashCode(face)]);
  }
  if (adopted.length === 0) return roles;

  const next = new Map(roles);
  const featureRoles = new Map(next.get(featureId) ?? []);
  for (const [role, hash] of adopted) {
    const hashes = featureRoles.get(role);
    if (!hashes) featureRoles.set(role, [hash]);
    else if (!hashes.includes(hash)) featureRoles.set(role, [...hashes, hash]);
  }
  next.set(featureId, featureRoles);
  return next;
}

/** Surface points on a face: its centre plus edge samples, for tool matching. */
function sampleFacePoints(
  face: Parameters<typeof captureHint>[0],
): Array<[number, number, number]> {
  const points: Array<[number, number, number]> = [];
  try {
    const center = faceCenter(face);
    points.push([center[0], center[1], center[2]]);
  } catch {
    // Non-analytic faces may not have a centre; edge samples still work.
  }
  for (const edge of getEdges(face).slice(0, 8)) {
    for (const t of [0.25, 0.5, 0.75]) {
      const point = curvePointAt(edge, t);
      points.push([point[0], point[1], point[2]]);
    }
  }
  return points;
}

/** True when a resolved face still matches the hint it was recorded with. */
function hintAgrees(
  ref: TopoRef,
  hint: {
    normal?: readonly [number, number, number];
    centroid?: readonly [number, number, number];
    area?: number;
  },
): boolean {
  const wantedNormal = ref.hint.normal;
  if (!wantedNormal || !hint.normal) return true;
  const dot =
    hint.normal[0] * wantedNormal[0] +
    hint.normal[1] * wantedNormal[1] +
    hint.normal[2] * wantedNormal[2];
  return dot >= 0.95;
}

/** Best geometric face match for a support hint; tolerant of centroid drift. */
function matchFaceByHint(
  solid: Shape3D,
  ref: TopoRef,
): Parameters<typeof captureHint>[0] | null {
  const wantedNormal = ref.hint.normal;
  if (!wantedNormal) return null;
  const wantedArea = ref.hint.area;
  let best: { face: Parameters<typeof captureHint>[0]; score: number } | null =
    null;
  for (const face of getFaces(solid)) {
    const hint = captureHint(face as Parameters<typeof captureHint>[0]);
    if (!hint.normal) continue;
    const normalDot =
      hint.normal[0] * wantedNormal[0] +
      hint.normal[1] * wantedNormal[1] +
      hint.normal[2] * wantedNormal[2];
    if (normalDot < 0.95) continue;
    const areaRatio =
      wantedArea !== undefined && hint.area !== undefined && hint.area > 0
        ? Math.min(hint.area, wantedArea) / Math.max(hint.area, wantedArea)
        : 1;
    if (areaRatio < 0.5) continue;
    const centroid = hint.centroid;
    const wantedCentroid = ref.hint.centroid;
    const distance =
      centroid && wantedCentroid
        ? Math.hypot(
            centroid[0] - wantedCentroid[0],
            centroid[1] - wantedCentroid[1],
            centroid[2] - wantedCentroid[2],
          )
        : 0;
    const score = normalDot + areaRatio - distance / 1000;
    if (!best || score > best.score) {
      best = { face: face as Parameters<typeof captureHint>[0], score };
    }
  }
  return best?.face ?? null;
}

/** Sample a face's outer and inner wires into world-space boundary loops. */
/** Sample an edge as a world-space polyline for a sketch projection. */
function edgeBoundary(
  solid: Solid,
  roles: RoleTable,
  ref: EdgeRef,
):
  | { points: [number, number, number][]; closed: boolean }
  | { broken: string } {
  try {
    const resolved = resolveEdgeOnSolid(solid, roles, ref);
    if ("broken" in resolved) return { broken: resolved.broken };
    const edge = resolved.edge;
    if (getCurveType(edge) === "LINE") {
      const start = curvePointAt(edge, 0);
      const end = curvePointAt(edge, 1);
      return {
        points: [
          [start[0], start[1], start[2]],
          [end[0], end[1], end[2]],
        ],
        closed: false,
      };
    }
    const length = curveLength(edge);
    const steps = Math.max(8, Math.min(64, Math.ceil(length / 1.5)));
    const points: [number, number, number][] = [];
    for (let index = 0; index <= steps; index += 1) {
      const point = curvePointAt(edge, index / steps);
      points.push([point[0], point[1], point[2]]);
    }
    const first = points[0]!;
    const last = points[points.length - 1]!;
    const closed =
      Math.hypot(first[0] - last[0], first[1] - last[1], first[2] - last[2]) <
      1e-6;
    if (closed) points.pop();
    return { points, closed };
  } catch {
    return {
      broken: "The selected edge no longer exists on the source body.",
    };
  }
}

function faceBoundary(
  solid: Solid,
  roles: RoleTable,
  ref: TopoRef,
):
  | {
      normal: [number, number, number];
      centroid: [number, number, number];
      loops: [number, number, number][][];
      confidence: "exact" | "geometric-fallback";
    }
  | { broken: "deleted" | "ambiguous" | "not-found" }
  | null {
  try {
    const resolved = resolveRef(
      {
        origin: ref.source,
        role: ref.role,
        hint: {
          entityType: "face",
          ...(ref.hint.normal ? { normal: ref.hint.normal } : {}),
          ...(ref.hint.centroid ? { centroid: ref.hint.centroid } : {}),
          ...(ref.hint.area !== undefined ? { area: ref.hint.area } : {}),
        },
      },
      roles,
      solid,
    );
    let face: Parameters<typeof captureHint>[0] | null =
      "face" in resolved ? resolved.face : null;
    let confidence: "exact" | "geometric-fallback" = "exact";
    if (face) {
      // A positional role can survive an upstream edit while now pointing at a
      // completely different face (splits, reordered iteration). Trust it only
      // when it still agrees with the geometric hint.
      const exactHint = captureHint(face);
      if (
        !exactHint.normal ||
        !hintAgrees(ref, {
          normal: exactHint.normal,
          centroid: exactHint.centroid,
          area: exactHint.area,
        })
      ) {
        face = null;
      }
    }
    if (!face) {
      // brepjs only falls back when the role is untracked. A role whose hashes
      // are stale (common after an upstream edit) should still use the geometric
      // hint, otherwise every positional role becomes a false lost support.
      const fallback = matchFaceByHint(solid, ref);
      if (!fallback) {
        return { broken: "face" in resolved ? "ambiguous" : resolved.reason };
      }
      face = fallback;
      confidence = "geometric-fallback";
    }
    const hint = captureHint(face);
    if (!hint.normal || !hint.centroid) return null;
    const loops: [number, number, number][][] = [];
    for (const wire of [outerWire(face), ...innerWires(face)]) {
      const segments = getEdges(wire).map((edge): [number, number, number][] => {
        // Straight edges only need their endpoints: sampling them would turn a
        // rectangle into hundreds of collinear reference points. Curves keep a
        // deterministic sample so dashes/constraints follow the arc.
        if (getCurveType(edge) === "LINE") {
          const start = curvePointAt(edge, 0);
          const end = curvePointAt(edge, 1);
          return [
            [start[0], start[1], start[2]],
            [end[0], end[1], end[2]],
          ];
        }
        const length = curveLength(edge);
        const steps = Math.max(2, Math.min(64, Math.ceil(length / 1.5)));
        const points: [number, number, number][] = [];
        for (let index = 0; index <= steps; index++) {
          const point = curvePointAt(edge, index / steps);
          points.push([point[0], point[1], point[2]]);
        }
        return points;
      });
      if (segments.length === 0) continue;

      // Edge order and orientation are not guaranteed by the kernel. Chain the
      // segments by matching endpoints so a side face is a real rectangle, not
      // four points in arbitrary order.
      const close = (
        a: [number, number, number],
        b: [number, number, number],
      ): boolean =>
        Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
      const loop = [...segments.shift()!];
      while (segments.length > 0) {
        const tail = loop[loop.length - 1]!;
        const index = segments.findIndex(
          (segment) =>
            close(segment[0]!, tail) ||
            close(segment[segment.length - 1]!, tail),
        );
        if (index < 0) break;
        const [segment] = segments.splice(index, 1);
        if (!segment) continue;
        const ordered = close(segment[0]!, tail)
          ? segment
          : [...segment].reverse();
        for (let pointIndex = 1; pointIndex < ordered.length; pointIndex++) {
          const point = ordered[pointIndex]!;
          if (!close(loop[loop.length - 1]!, point)) loop.push(point);
        }
      }
      if (loop.length >= 2 && close(loop[0]!, loop[loop.length - 1]!)) {
        loop.pop();
      }
      if (loop.length < 3) continue;

      // Normalize winding and start so repeated rebuilds compare equal even if
      // the kernel returns the wire edges in a different order.
      const normal = hint.normal;
      let areaX = 0;
      let areaY = 0;
      let areaZ = 0;
      for (let index = 0; index < loop.length; index++) {
        const a = loop[index]!;
        const b = loop[(index + 1) % loop.length]!;
        areaX += (a[1] - b[1]) * (a[2] + b[2]);
        areaY += (a[2] - b[2]) * (a[0] + b[0]);
        areaZ += (a[0] - b[0]) * (a[1] + b[1]);
      }
      if (areaX * normal[0] + areaY * normal[1] + areaZ * normal[2] < 0) {
        loop.reverse();
      }
      let startIndex = 0;
      for (let index = 1; index < loop.length; index++) {
        const point = loop[index]!;
        const best = loop[startIndex]!;
        if (
          point[0] < best[0] - 1e-9 ||
          (Math.abs(point[0] - best[0]) <= 1e-9 &&
            (point[1] < best[1] - 1e-9 ||
              (Math.abs(point[1] - best[1]) <= 1e-9 &&
                point[2] < best[2] - 1e-9)))
        ) {
          startIndex = index;
        }
      }
      loops.push([
        ...loop.slice(startIndex),
        ...loop.slice(0, startIndex),
      ]);
    }
    if (loops.length === 0) return null;
    return {
      normal: [hint.normal[0], hint.normal[1], hint.normal[2]],
      centroid: [hint.centroid[0], hint.centroid[1], hint.centroid[2]],
      loops,
      confidence,
    };
  } catch {
    return null;
  }
}

function buildEdgeBlendFeature(
  feature: KernelEdgeBlendFeature,
  base: Solid,
  baseRoles: RoleTable,
  upstream: readonly FeatureBuildStatus[],
): { solid: Solid; roles: RoleTable } {
  const size = feature.kind === "fillet" ? feature.radius : feature.distance;
  if (!Number.isFinite(size) || size <= 0) {
    throw new Error(
      `${feature.kind === "fillet" ? "Fillet radius" : "Chamfer distance"} must be greater than zero.`,
    );
  }
  if (feature.edges.length === 0) {
    throw new Error(`Select at least one edge to ${feature.kind}.`);
  }

  const resolved: ResolvedEdge[] = [];
  try {
    const missing: string[] = [];
    for (const ref of feature.edges) {
      if (ref.faces.some(face => upstream.some(step => step.featureId === bodyCreatorId(face.source) && step.status !== "ok"))) {
        missing.push(edgeRefKey(ref));
        continue;
      }
      const edge = resolveEdgeOnSolid(base, baseRoles, ref);
      if ("broken" in edge) missing.push(edgeRefKey(ref));
      else resolved.push(edge);
    }
    if (missing.length) {
      throw new UnresolvedInputs("Reselect or remove each unresolved edge on the input body.", { missingEdgeKeys: missing });
    }

    const edges = resolved.map((entry) => entry.edge);
    const outcome = feature.kind === "fillet"
      ? filletWithEvolution(base as ValidSolid, edges, size)
      : chamferWithEvolution(base as ValidSolid, edges, size);
    if (!outcome.ok) {
      const { code, message } = outcome.error;
      if (code === "CHAMFER_FAILED") {
        const matchingArc = edges.some((edge) => {
          const radius = circularEdgeRadius(edge);
          return radius !== null && Math.abs(radius - size) < 1e-6;
        });
        const detail = matchingArc ? " A selected arc has the same radius." : "";
        throw new Error(`The ${size} mm chamfer could not be built.${detail} Try a smaller distance or change the selected edges.`);
      }
      if (code === "FILLET_FAILED") {
        throw new Error(`The ${size} mm fillet could not be built. Try a smaller radius or change the selected edges.`);
      }
      throw new Error(message);
    }
    const result = outcome.value;
    // OCCT reports an empty evolution for both fillets and chamfers, so
    // `updateRoles` cannot carry the face roles across. Re-derive them from
    // geometry: the adjacent faces are trimmed but keep their surface and
    // position, and the generated faces are the new ones between each pair.
    const remap = remapRolesByGeometry(base, result.shape as Solid, baseRoles);
    const roles = adoptBlendFaces(
      result.shape as Solid,
      remap,
      resolved,
      feature.featureId,
      feature.kind,
    );
    return { solid: result.shape as Solid, roles };
  } finally {
    // `sharedEdges` hands back fresh, caller-owned edge handles. Faces are
    // borrowed and must not be disposed here.
    for (const entry of resolved) entry.edge.delete();
  }
}

interface ResolvedEdge {
  edge: Edge;
  /** The two pre-fillet faces the edge bounded. */
  faces: [Face, Face];
}

function mergeSameDomain(solid: Solid): Solid | null {
  if (!kernelAdapter || !rawKernel) return null;
  try {
    const handle = kernelAdapter.shapeId(solid.wrapped) as ShapeHandle;
    const merged = rawKernel.unifySameDomain(handle);
    return castShape(kernelAdapter.adoptShape(merged)) as Solid;
  } catch {
    return null;
  }
}

/**
 * Move one full cylindrical hole or boss wall radially by changing its
 * radius. A hole is enlarged with a bigger cut cylinder and shrunk by fusing
 * an annular tube; a boss is grown with a bigger cylinder and shrunk by cutting
 * an annular tube. The wall itself keeps its role and downstream refs.
 */
/**
 * True when two adjacent faces meet tangentially along their shared edge. This
 * distinguishes a top-edge fillet (the fillet normal matches the face normal at
 * the edge) from a hole/boss wall that crosses the face at an angle.
 */
function tangentNeighbour(
  selected: Parameters<typeof captureHint>[0],
  neighbour: Parameters<typeof captureHint>[0],
): boolean {
  try {
    for (const edge of sharedEdges(selected as Face, neighbour as Face)) {
      const point = curvePointAt(edge, 0.5);
      const a = unit(normalAt(selected as Face, point));
      const b = unit(normalAt(neighbour as Face, point));
      if (Math.abs(dot(a, b)) > 0.999) return true;
    }
  } catch {
    return false;
  }
  return false;
}

interface OffsetPlane {
  normal: Vec3;
  /** dot(normal, pointOnPlane), with a unit normal. */
  d: number;
}

function facePlane(face: Face): OffsetPlane {
  const center = faceCenter(face);
  const normal = unit(normalAt(face, center));
  return { normal, d: dot(normal, center) };
}

function pointKey(point: Vec3): string {
  return `${Math.round(point[0] * 1e6)},${Math.round(point[1] * 1e6)},${Math.round(point[2] * 1e6)}`;
}

function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function intersectPlanes(
  a: OffsetPlane,
  b: OffsetPlane,
  c: OffsetPlane,
): Vec3 | null {
  const bc = cross3(b.normal, c.normal);
  const det = dot(a.normal, bc);
  if (Math.abs(det) < 1e-9) return null;
  const ca = cross3(c.normal, a.normal);
  const ab = cross3(a.normal, b.normal);
  const point = scale(
    add(add(scale(bc, a.d), scale(ca, b.d)), scale(ab, c.d)),
    1 / det,
  );
  return point.every((value) => Number.isFinite(value)) ? point : null;
}

/** Walk a closed wire's edges and return its vertices in order. */
function orderedWirePoints(wire: ClosedWire): Vec3[] {
  const edges = getEdges(wire);
  if (edges.length < 3) {
    throw new Error(
      "The selected face has a curved outer boundary; slanted planar neighbours need straight edges.",
    );
  }
  const incidents = new Map<
    string,
    Array<{ index: number; other: string }>
  >();
  const pointByKey = new Map<string, Vec3>();
  const endpoints: Array<[string, string]> = [];
  for (const [index, edge] of edges.entries()) {
    const start = curvePointAt(edge, 0);
    const end = curvePointAt(edge, 1);
    const startKey = pointKey(start);
    const endKey = pointKey(end);
    pointByKey.set(startKey, start);
    pointByKey.set(endKey, end);
    endpoints.push([startKey, endKey]);
    for (const [key, other] of [
      [startKey, endKey],
      [endKey, startKey],
    ] as const) {
      const list = incidents.get(key) ?? [];
      list.push({ index, other });
      incidents.set(key, list);
    }
  }
  for (const list of incidents.values()) {
    if (list.length !== 2) {
      throw new Error(
        "The outer edges could not be ordered into one loop. Edit the outline or move the offset earlier.",
      );
    }
  }
  const start = endpoints[0]![0];
  const ordered: string[] = [start];
  let current = start;
  let previous = -1;
  for (let step = 0; step < edges.length; step += 1) {
    const next = incidents
      .get(current)!
      .find((candidate) => candidate.index !== previous);
    if (!next) break;
    previous = next.index;
    current = next.other;
    if (current === start) break;
    ordered.push(current);
  }
  if (ordered.length !== edges.length || current !== start) {
    throw new Error(
      "The selected face's outer boundary could not be followed; edit the sketch or the feature.",
    );
  }
  return ordered.map((key) => pointByKey.get(key)!);
}

function wireFromPoints(points: Vec3[]): ClosedWire & PlanarWire {
  const edges = points.map((point, index) =>
    line(point, points[(index + 1) % points.length]!),
  );
  return unwrap(wireLoop(edges)) as ClosedWire & PlanarWire;
}

function otherFaceOnEdge(
  solid: Solid,
  edge: Edge,
  selectedHash: number,
): Face {
  const others = facesOfEdge(solid, edge).filter(
    (face) => getHashCode(face) !== selectedHash,
  );
  if (others.length !== 1) {
    throw new Error(
      "The selected face does not have a simple straight wall on every edge; edit the feature before offsetting it.",
    );
  }
  return others[0] as Face;
}

/** A convex outer loop has the same turn direction at every non-collinear vertex. */
function isConvexLoop(points: Vec3[], normal: Vec3): boolean {
  if (points.length < 3) return false;
  let sign = 0;
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index]!;
    const b = points[(index + 1) % points.length]!;
    const c = points[(index + 2) % points.length]!;
    const turn = dot(
      cross3(
        [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        [c[0] - b[0], c[1] - b[1], c[2] - b[2]],
      ),
      normal,
    );
    if (Math.abs(turn) < 1e-9) continue;
    const next = Math.sign(turn);
    if (sign !== 0 && next !== sign) return false;
    sign = next;
  }
  return true;
}

/** A lofted shape is a solid, or a shell that can be closed into one. */
function loftToSolid(
  wires: ClosedWire[],
  scope: {
    track: <T extends Shape3D>(shape: T) => T;
  },
): Solid {
  const shape = scope.track(unwrap(loft(wires, { ruled: true })));
  if (isSolid(shape)) return shape;
  if (isShell(shape)) {
    return scope.track(unwrap(solidFromShell(shape)));
  }
  shape.delete();
  throw new Error(
    "The offset could not build a valid move volume; edit the walls or split the face into simpler steps.",
  );
}

/**
 * Build the material a slanted planar neighbour move adds/removes. The tool is
 * the ruled loft between the old face boundary and the moved boundary; the
 * neighbouring planes supply each moved vertex, so the side walls stay on the
 * existing adjacent planes and the later boolean extends them.
 */
function buildPlanarMoveTool(
  base: Solid,
  face: Parameters<typeof captureHint>[0],
  normal: Vec3,
  distance: number,
): Solid {
  const faceAsFace = face as Face;
  const selectedHash = getHashCode(faceAsFace);
  const outer = outerWire(faceAsFace);
  const outerPoints = orderedWirePoints(outer);
  if (!isConvexLoop(outerPoints, normal)) {
    throw new Error(offsetNonConvexFaceMessage());
  }

  const planesByVertex = new Map<string, OffsetPlane[]>();
  for (const edge of getEdges(outer)) {
    if (String(getCurveType(edge)).toUpperCase() !== "LINE") {
      throw new Error(
        "The selected face has a curved outer edge; slanted planar neighbours need straight edges.",
      );
    }
    const startKey = pointKey(curvePointAt(edge, 0));
    const endKey = pointKey(curvePointAt(edge, 1));
    const neighbour = otherFaceOnEdge(base, edge, selectedHash);
    const type = String(faceGeomType(neighbour)).toUpperCase();
    if (!type.includes("PLANE")) {
      throw new Error(
        offsetMixedSlantedCurvedMessage(String(faceGeomType(neighbour))),
      );
    }
    const plane = facePlane(neighbour);
    for (const key of [startKey, endKey]) {
      const list = planesByVertex.get(key) ?? [];
      list.push(plane);
      planesByVertex.set(key, list);
    }
  }

  const selectedPlane: OffsetPlane = {
    normal,
    d: dot(normal, faceCenter(faceAsFace)) + distance,
  };
  const movedByKey = new Map<string, Vec3>();
  for (const [key, planes] of planesByVertex) {
    if (planes.length !== 2) {
      throw new Error(
        "The selected face has a non-manifold corner; edit the feature before offsetting it.",
      );
    }
    const moved = intersectPlanes(selectedPlane, planes[0]!, planes[1]!);
    if (!moved) {
      throw new Error(
        "The offset would collapse or twist a corner; reduce the distance or edit the adjacent walls.",
      );
    }
    movedByKey.set(key, moved);
  }
  const movedOuterPoints = outerPoints.map(
    (point) => movedByKey.get(pointKey(point))!,
  );

  const holes = innerWires(faceAsFace);
  const sweep = scale(normal, distance);
  return withScope((scope) => {
    const newOuter = scope.track(wireFromPoints(movedOuterPoints));
    const newHoles = holes.map((hole) => {
      for (const edge of getEdges(hole)) {
        const neighbour = otherFaceOnEdge(base, edge, selectedHash);
        const type = String(faceGeomType(neighbour)).toUpperCase();
        if (type.includes("PLANE")) {
          if (Math.abs(dot(facePlane(neighbour).normal, normal)) > 0.01) {
            throw new Error(offsetHoleWallMessage());
          }
        } else if (type.includes("CYL")) {
          const axis = faceAxis(neighbour);
          if (!axis || Math.abs(dot(unit(axis.direction), normal)) < 0.99) {
            throw new Error(offsetHoleWallMessage());
          }
        } else {
          throw new Error(offsetHoleWallMessage());
        }
      }
      return scope.track(translate(hole, sweep) as ClosedWire);
    });
    let tool = loftToSolid([outer, newOuter], scope);
    for (let index = 0; index < holes.length; index += 1) {
      const cutter = loftToSolid([holes[index]!, newHoles[index]!], scope);
      tool = scope.track(unwrap(cut(tool, cutter)));
    }
    if (!isValid(tool)) {
      throw new Error(
        "The offset did not produce a valid closed body; edit the walls or split the face into simpler steps.",
      );
    }
    return unwrap(clone(tool));
  });
}

/**
 * A partial cylindrical wall bounded by two radial planar caps. The tool is an
 * annular sector revolved around the same axis; the cap planes stay fixed, so
 * the boolean extends/trims them just like the planar-move case.
 */
function buildPartialCylinderTool(
  base: Solid,
  selectedFace: Parameters<typeof captureHint>[0],
  axis: { origin: Vec3; direction: Vec3 },
  radius: number,
  newRadius: number,
  lo: number,
  hi: number,
  radialSign: 1 | -1,
  extendLo: boolean,
  extendHi: boolean,
): { tool: Solid; mode: "fuse" | "cut" } {
  const w = unit(axis.direction);
  const reference: Vec3 = Math.abs(w[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = unit(add(reference, scale(w, -dot(reference, w))));
  const v = cross3(w, u);
  const radialAt = (theta: number): Vec3 =>
    add(scale(u, Math.cos(theta)), scale(v, Math.sin(theta)));
  const angleOf = (point: Vec3): number => {
    const relative = add(point, scale(axis.origin, -1));
    const axial = dot(relative, w);
    const radial = add(relative, scale(w, -axial));
    return Math.atan2(dot(radial, v), dot(radial, u));
  };

  const selectedHash = getHashCode(selectedFace as Face);
  const endAngles: number[] = [];
  for (const edge of getEdges(selectedFace as Face)) {
    if (String(getCurveType(edge)).toUpperCase() !== "LINE") continue;
    const start = curvePointAt(edge, 0);
    const end = curvePointAt(edge, 1);
    const direction = unit([
      end[0] - start[0],
      end[1] - start[1],
      end[2] - start[2],
    ]);
    // The end caps are the generatrices: straight edges parallel to the axis.
    if (Math.abs(dot(direction, w)) < 0.99) continue;
    const neighbour = otherFaceOnEdge(base, edge, selectedHash);
    if (!String(faceGeomType(neighbour)).toUpperCase().includes("PLANE")) {
      throw new Error(offsetPartialCapMessage());
    }
    const plane = facePlane(neighbour);
    const relative = add(start, scale(axis.origin, -1));
    const axial = dot(relative, w);
    const radial = add(relative, scale(w, -axial));
    const radialUnit = unit(radial);
    // A radial cap contains the axis and the radius: its normal is tangential.
    if (
      Math.abs(dot(plane.normal, w)) > 0.01 ||
      Math.abs(dot(plane.normal, radialUnit)) > 0.01
    ) {
      throw new Error(offsetPartialCapMessage());
    }
    endAngles.push(angleOf(start));
  }
  if (endAngles.length !== 2) {
    throw new Error(offsetPartialCapMessage());
  }

  const tau = Math.PI * 2;
  const normalize = (angle: number): number =>
    ((angle % tau) + tau) % tau;
  const a = normalize(endAngles[0]!);
  const b = normalize(endAngles[1]!);
  const ccw = normalize(b - a);
  const mid = normalize(angleOf(faceCenter(selectedFace as Face)));
  const midDelta = normalize(mid - a);
  const start = midDelta <= ccw + 1e-6 ? a : b;
  const span = midDelta <= ccw + 1e-6 ? ccw : tau - ccw;
  if (!(span > 1e-6) || span > tau - 1e-6) {
    throw new Error(offsetPartialCapMessage());
  }

  const grows = newRadius > radius;
  const mode: "fuse" | "cut" =
    radialSign < 0 ? (grows ? "cut" : "fuse") : grows ? "fuse" : "cut";
  const radialOverlap = 0.01;
  const inner =
    radialSign < 0
      ? grows
        ? radius - radialOverlap
        : newRadius
      : grows
        ? radius - radialOverlap
        : newRadius;
  const outer =
    radialSign < 0
      ? grows
        ? newRadius
        : radius + radialOverlap
      : grows
        ? newRadius
        : radius + radialOverlap;
  const pad = 0.25;
  const zLo = lo - (extendLo ? pad : 0);
  const zHi = hi + (extendHi ? pad : 0);
  const radial = radialAt(start);
  const point = (r: number, z: number): Vec3 =>
    add(add(axis.origin, scale(w, z)), scale(radial, r));
  const profilePoints = [
    point(inner, zLo),
    point(outer, zLo),
    point(outer, zHi),
    point(inner, zHi),
  ];

  return withScope((scope) => {
    const wire = scope.track(wireFromPoints(profilePoints));
    const profile = scope.track(unwrap(face(wire)));
    const shape = scope.track(
      unwrap(
        revolve(
          profile as unknown as Parameters<typeof revolve>[0],
          { axis: w, at: axis.origin, angle: span },
        ),
      ),
    );
    let tool: Solid;
    if (isSolid(shape)) {
      tool = shape;
    } else if (isShell(shape)) {
      tool = scope.track(unwrap(solidFromShell(shape)));
    } else {
      throw new Error(
        "The offset could not build a valid sector; edit the wall or split the face into simpler steps.",
      );
    }
    if (!isValid(tool)) {
      throw new Error(
        "The offset did not produce a valid closed body; edit the walls or split the face into simpler steps.",
      );
    }
    return { tool: unwrap(clone(tool)), mode };
  });
}

function moveCylindricalWall(
  distance: number, base: Solid, face: Face,
): Solid {
  const axis = faceAxis(face as Face);
  if (!axis) {
    throw new Error("The selected cylindrical face has no stable axis.");
  }
  const info = cylinderHint(face);
  if (info.radius === undefined || info.radialSign === undefined) {
    throw new Error("The selected cylindrical face has no stable radius.");
  }
  const [lo, hi] = faceAxialExtent(face, axis);
  const height = hi - lo;
  if (!(height > 1e-6)) {
    throw new Error("The selected cylindrical face has no usable extent.");
  }
  const area = captureHint(face).area;
  const fullArea = 2 * Math.PI * info.radius * height;
  if (area === undefined) {
    throw new Error("The selected cylindrical face has no usable area.");
  }
  const full = Math.abs(area - fullArea) <= Math.max(1e-5, fullArea * 1e-6);
  if (full && (!hasPlanarRim(base, face, axis, lo) || !hasPlanarRim(base, face, axis, hi))) {
    throw new Error("This cylindrical wall meets a curved or oblique shoulder. Edit its profile to continue that shoulder.");
  }

  const newRadius = info.radius + distance * info.radialSign;
  if (!(newRadius > 1e-6)) {
    throw new Error("The offset is too large for this hole or boss.");
  }

  const basePoint = add(axis.origin, scale(axis.direction, lo));
  let tool: Solid;
  let mode: "fuse" | "cut";
  if (!full) {
    const grows = newRadius > info.radius;
    const holeGrows = info.radialSign < 0 && grows;
    const [bodyLo, bodyHi] = solidAxialExtent(base, axis);
    const openAtLo = Math.abs(lo - bodyLo) < 1e-2;
    const openAtHi = Math.abs(hi - bodyHi) < 1e-2;
    const partial = buildPartialCylinderTool(
      base,
      face,
      axis,
      info.radius,
      newRadius,
      lo,
      hi,
      info.radialSign,
      holeGrows && openAtLo,
      holeGrows && openAtHi,
    );
    tool = partial.tool;
    mode = partial.mode;
  } else {
    // Limit the change to the annulus between this wall's own planar rims.
    // Other bosses can extend above a hole, and a coaxial pin may sit inside it.
    const options = { at: basePoint, axis: axis.direction };
    using outer = cylinder(Math.max(info.radius, newRadius), height, options);
    using inner = cylinder(Math.min(info.radius, newRadius), height, options);
    tool = unwrap(cut(outer, inner));
    mode = distance > 0 ? "fuse" : "cut";
  }

  let solid: Solid;
  try {
    solid = unwrap(mode === "fuse" ? fuse(base, tool) : cut(base, tool));
  } finally {
    tool.delete();
  }

  try {
    if (isEmpty(solid)) {
      throw new Error("The offset removes the whole body.");
    }
    if (getSolids(solid).length !== 1) {
      throw new Error("The offset did not produce a single body.");
    }
    if (!isValid(solid)) {
      throw new Error("The offset did not produce a valid closed body.");
    }
    const merged = mergeSameDomain(solid);
    if (merged) {
      if (
        isValid(merged) &&
        getFaces(merged).length <= getFaces(solid).length
      ) {
        solid.delete();
        solid = merged;
      } else {
        merged.delete();
      }
    }
    const before = unwrap(measureVolume(base));
    const after = unwrap(measureVolume(solid));
    if (full) {
      const expected = Math.sign(distance) * Math.PI * height * Math.abs(newRadius ** 2 - info.radius ** 2);
      if (Math.abs(after - before - expected) > 1e-5 * Math.max(1, Math.abs(expected)))
        throw new Error("The moved cylindrical wall meets another feature. Reduce the distance.");
      uniqueOffsetFace(solid, offsetSurface(face), distance);
    }
    if (Math.abs(after - before) < 1e-6) {
      throw new Error("The offset did not change the body.");
    }
    return solid;
  } catch (error) {
    solid.delete();
    throw error;
  }
}

/** A circular rim can extend radially within a plane normal to its axis. */
function hasPlanarRim(
  base: Solid,
  face: Parameters<typeof captureHint>[0],
  axis: { origin: Vec3; direction: Vec3 },
  endAxial: number,
): boolean {
  const faceAsFace = face as Face;
  for (const edge of getEdges(faceAsFace)) {
    const point = curvePointAt(edge, 0.5);
    const axial = dot(
      add(point, scale(axis.origin, -1)),
      axis.direction,
    );
    if (Math.abs(axial - endAxial) > 1e-2) continue;
    const neighbours = facesOfEdge(base, edge).filter(
      (candidate) => getHashCode(candidate) !== getHashCode(faceAsFace),
    );
    if (
      neighbours.some((candidate) =>
        String(faceGeomType(candidate)).toUpperCase().includes("PLANE") &&
        Math.abs(dot(facePlane(candidate as Face).normal, axis.direction)) > 1 - 1e-6,
      )
    ) {
      return true;
    }
  }
  return false;
}

function faceAxialExtent(
  face: Parameters<typeof captureHint>[0],
  axis: { origin: Vec3; direction: Vec3 },
): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const edge of getEdges(face as Face)) {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const point = curvePointAt(edge, t);
      const axial = dot(
        add(point, scale(axis.origin, -1)),
        axis.direction,
      );
      lo = Math.min(lo, axial);
      hi = Math.max(hi, axial);
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    throw new Error("The selected cylindrical face has no usable extent.");
  }
  return [lo, hi];
}

function solidAxialExtent(
  solid: Solid,
  axis: { origin: Vec3; direction: Vec3 },
): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const vertex of getVertices(solid)) {
    const point = vertexPosition(
      vertex as Parameters<typeof vertexPosition>[0],
    );
    const axial = dot(add(point, scale(axis.origin, -1)), axis.direction);
    lo = Math.min(lo, axial);
    hi = Math.max(hi, axial);
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    throw new Error("The body has no usable extent for this offset.");
  }
  return [lo, hi];
}

function transferCylinderRole(
  post: Solid,
  remap: RoleRemap,
  baseRoles: RoleTable,
  preHash: number,
  axis: { origin: Vec3; direction: Vec3 },
  radius: number,
  featureId: string,
): RoleTable {
  const next: MutableRoleTable = new Map();
  for (const [origin, roleMap] of remap.roles) {
    const copy = new Map<string, number[]>();
    for (const [role, hashes] of roleMap) copy.set(role, [...hashes]);
    next.set(origin, copy);
  }
  const claimed = new Set(remap.claimed);
  const owners: Array<{ origin: string; role: string }> = [];
  for (const [origin, roleMap] of baseRoles) {
    for (const [role, hashes] of roleMap) {
      if (hashes.includes(preHash)) owners.push({ origin, role });
    }
  }

  let best: { hash: number; score: number } | null = null;
  for (const candidate of getFaces(post) as Array<Parameters<typeof captureHint>[0]>) {
    const hash = getHashCode(candidate);
    if (claimed.has(hash)) continue;
    if (!String(faceGeomType(candidate as Face)).toUpperCase().includes("CYL")) {
      continue;
    }
    const candidateAxis = faceAxis(candidate as Face);
    const hint = cylinderHint(candidate);
    if (!candidateAxis || hint.radius === undefined) continue;
    if (Math.abs(dot(unit(candidateAxis.direction), unit(axis.direction))) < 0.999) {
      continue;
    }
    const relative = add(candidateAxis.origin, scale(axis.origin, -1));
    const axial = dot(relative, unit(axis.direction));
    const radial = add(relative, scale(unit(axis.direction), -axial));
    const axisDistance = Math.hypot(radial[0], radial[1], radial[2]);
    if (axisDistance > 0.05) continue;
    const radiusDiff = Math.abs(hint.radius - radius);
    if (radiusDiff > 0.05) continue;
    const score = radiusDiff + axisDistance;
    if (!best || score < best.score) best = { hash, score };
  }

  if (best && owners.length > 0) {
    for (const owner of owners) {
      const roleMap = next.get(owner.origin) ?? new Map<string, number[]>();
      const hashes = roleMap.get(owner.role) ?? [];
      if (!hashes.includes(best.hash)) hashes.push(best.hash);
      roleMap.set(owner.role, hashes);
      next.set(owner.origin, roleMap);
    }
    claimed.add(best.hash);
  }

  const featureRoles = new Map<string, number[]>();
  let anonymous = 0;
  for (const candidate of getFaces(post) as Array<Parameters<typeof captureHint>[0]>) {
    const hash = getHashCode(candidate);
    if (claimed.has(hash)) continue;
    featureRoles.set(`offset:face_${anonymous++}`, [hash]);
    claimed.add(hash);
  }
  if (featureRoles.size > 0) next.set(featureId, featureRoles);
  return next;
}

/** Takes ownership of the temporary source. Cached prefixes are never mutated. */
function replayExtrusions(
  solid: Solid,
  tools: readonly { params: ExtrudeParams; operation: "join" | "cut" }[],
): Solid {
  try {
    for (const step of tools) {
      using tool = buildSolid(step.params, solid);
      const volume = unwrap(measureVolume(solid));
      const next = unwrap(step.operation === "cut" ? cut(solid, tool) : fuse(solid, tool)) as Solid;
      solid.delete();
      solid = next;
      if (
        !isValid(solid) ||
        getSolids(solid).length !== 1 ||
        (unwrap(measureVolume(solid)) - volume) * (step.operation === "cut" ? -1 : 1) <= 1e-8
      )
        throw new Error(
          "The moved wall would disconnect a body or remove a later extrusion. Reduce the distance.",
        );
    }
    return solid;
  } catch (error) {
    solid.delete();
    throw error;
  }
}

/** Side-wall edges lie on the source segment in sketch coordinates. Use the actual
 * trim, including intermediate edge points so an arc cannot match its chord. */
function wallSamples(face: Face, frame: ExtrudeParams["frame"]) {
  const edges = getEdges(face);
  return edges.flatMap((edge) =>
    [0, 0.5, 1].map((t) => sectionPoint(frame, curvePointAt(edge, t))),
  );
}

function moveExtrudedWall(body: BodyState, selected: Face, feature: KernelOffsetFaceFeature) {
  if (!body.prism) return;
  const hash = getHashCode(selected);
  for (const step of [body.prism.source, ...body.prism.tools]) {
    const owners = body.roles.get(step.id);
    if (!owners || ![...owners.values()].some((hashes) => hashes.includes(hash))) continue;
    const { regions, frame } = step.params;
    if (!regions.some((r) => r.outer.kind === "path")) continue;
    const samples = wallSamples(selected, frame);
    if (!samples.length) continue;
    const matches = regions.flatMap((region, regionIndex) => {
      const loop = region.outer;
      if (loop.kind !== "path") return [];
      return loop.segments.flatMap((s, i) =>
        samples.every((p) => onSegment(s, p)) ? [{ loop, i, regionIndex }] : [],
      );
    });
    if (matches.length !== 1) continue;
    const { loop, i, regionIndex } = matches[0]!;
    const moved = offsetSectionWall(
      loop,
      i,
      feature.distance * ("operation" in step && step.operation === "cut" ? -1 : 1),
    );
    if (!moved) continue;
    const params = {
      ...step.params,
      regions: regions.map((r, j) => (j === regionIndex ? { ...r, outer: moved } : r)),
    };
    const prism: PrismHistory = {
      source: step === body.prism.source ? { ...step, params } : body.prism.source,
      tools: body.prism.tools.map((tool) => (tool === step ? { ...tool, params } : tool)),
    };
    const solid = replayExtrusions(buildSolid(prism.source.params, null), prism.tools);
    try {
      const preFaces = getFaces(body.solid) as Face[],
        postFaces = getFaces(solid) as Face[];
      if (
        !isValid(solid) ||
        getSolids(solid).length !== 1 ||
        postFaces.length !== preFaces.length ||
        (unwrap(measureVolume(solid)) - unwrap(measureVolume(body.solid))) *
          Math.sign(feature.distance) <=
          1e-8
      )
        throw new Error(
          "The offset would collapse a wall or change the body topology. Reduce the distance.",
        );
      const pre = preFaces.map((face) => ({ face, points: wallSamples(face, frame) }));
      const post = postFaces.map((face) => ({ face, points: wallSamples(face, frame) }));
      const successors = new Map<number, Face>();
      for (const [j, segment] of moved.segments.entries()) {
        if (segment === loop.segments[j]) continue;
        const old = pre.filter(
          (f) => f.points.length && f.points.every((p) => onSegment(loop.segments[j]!, p)),
        );
        const after = post.filter(
          (f) => f.points.length && f.points.every((p) => onSegment(segment, p)),
        );
        if (!old.length && !after.length) continue; // Covered by a later extrusion.
        if (old.length !== 1 || after.length !== 1)
          throw new Error(
            "The extrusion wall is split or missing. Move the offset before the feature that trims it.",
          );
        successors.set(getHashCode(old[0]!.face), after[0]!.face);
      }
      if (
        !successors.has(hash) ||
        new Set([...successors.values()].map((f) => getHashCode(f))).size !== successors.size
      )
        throw new Error("The offset could not follow each moved wall.");
      const remap = remapRolesByGeometry(body.solid, solid, body.roles, successors);
      return { solid, roles: adoptUnnamedFaces(solid, remap, feature.featureId, "offset"), prism };
    } catch (error) {
      solid.delete();
      throw error;
    }
  }
}

function moveTurnedFace(body: BodyState, source: Face, feature: KernelOffsetFaceFeature) {
  if (!body.turn) return;
  const owners = body.roles.get(body.id);
  if (!owners || ![...owners.values()].some((hashes) => hashes.includes(getHashCode(source))))
    return;
  const { distance } = feature;
  const section = offsetTurnedSection(body.turn.params, captureHint(source), distance);
  if (!section) return;
  const solid = replayExtrusions(buildRevolveSolid(section.params), body.turn.tools);
  try {
    const successors = (getFaces(solid) as Face[]).filter((face) =>
      section.matchesResult(captureHint(face)),
    );
    if (
      successors.length !== 1 ||
      !isValid(solid) ||
      getSolids(solid).length !== 1 ||
      getFaces(solid).length !== getFaces(body.solid).length ||
      (unwrap(measureVolume(solid)) - unwrap(measureVolume(body.solid))) * Math.sign(distance) <=
        1e-8
    )
      throw new Error("The offset would remove a face or trim its boundary. Reduce the distance.");
    const moved = new Map([[getHashCode(source), successors[0]!]]);
    const remap = remapRolesByGeometry(body.solid, solid, body.roles, moved);
    return {
      solid,
      roles: adoptUnnamedFaces(solid, remap, feature.featureId, "offset"),
      turn: { params: section.params, tools: body.turn.tools },
    };
  } catch (error) {
    solid.delete();
    throw error;
  }
}

/** Resolve every input on its prefix and atomically rebuild the selected surfaces. */
function buildOffsetFaceFeature(
  feature: KernelOffsetFaceFeature,
  body: BodyState,
  upstream: readonly FeatureBuildStatus[],
): Omit<BodyState, "id"> {
  const { solid: base, roles: baseRoles } = body;
  const { distance } = feature;
  if (!Number.isFinite(distance) || distance === 0)
    throw new Error("Offset distance must be greater than zero.");
  if (!feature.faces.length) throw new Error("Select at least one face to offset.");
  const refs = [...feature.faces].sort(
    (a, b) =>
      faceRefKey(a).localeCompare(faceRefKey(b)) ||
      JSON.stringify(a.hint.centroid ?? []).localeCompare(JSON.stringify(b.hint.centroid ?? [])),
  );
  const faces = resolveInputFaces(
    refs,
    base,
    baseRoles,
    upstream,
    "An offset face is missing on the input body. Reselect or remove each lost face.",
  );
  const selected = [...new Map(faces.map((face) => [getHashCode(face), face])).values()];
  if (selected.length === 1) {
    const turned = moveTurnedFace(body, selected[0]!, feature);
    if (turned) return turned;
    const prism = moveExtrudedWall(body, selected[0]!, feature);
    if (prism) return prism;
  }
  const cylinders = selected.filter((face) =>
    String(faceGeomType(face)).toUpperCase().includes("CYL"),
  );
  if (cylinders.length && cylinders.length !== selected.length)
    throw new Error(offsetMultipleCylinderSelectionMessage());
  if (selected.length === 1 && cylinders.length) {
    const face = cylinders[0]!;
    const axis = faceAxis(face)!;
    const hint = cylinderHint(face);
    const solid = moveCylindricalWall(distance, base, face);
    try {
      const roles = transferCylinderRole(
        solid,
        remapRolesByGeometry(base, solid, baseRoles),
        baseRoles,
        getHashCode(face),
        axis,
        hint.radius! + distance * hint.radialSign!,
        feature.featureId,
      );
      return { solid, roles };
    } catch (error) {
      solid.delete();
      throw error;
    }
  }
  if (!cylinders.length) {
    for (const face of selected) {
      const type = String(faceGeomType(face)).toUpperCase();
      if (!type.includes("PLANE")) throw new Error(offsetSelectedSurfaceMessage(type));
    }
    const planes = selected.map(facePlane);
    if (planes.every((p) => Math.abs(dot(p.normal, planes[0]!.normal)) > 1 - 1e-9)) {
      return buildPlanarOffset(feature, base, baseRoles, selected);
    }
  }
  // Old face trims are no longer correct once an adjacent face moves. Follow each
  // supporting surface on the intermediate B-rep, then check every final face.
  const surfaces = selected.map(offsetSurface);
  let solid = base;
  try {
    for (const surface of surfaces) {
      const face = uniqueOffsetFace(solid, surface, 0);
      const next =
        surface.kind === "plane"
          ? movePlanarFaces(distance, solid, [face])
          : moveCylindricalWall(distance, solid, face);
      if (solid !== base) solid.delete();
      solid = next;
    }
    const moved = new Map(
      selected.map((face, i) => [
        getHashCode(face),
        uniqueOffsetFace(solid, surfaces[i]!, distance),
      ]),
    );
    if (new Set([...moved.values()].map((face) => getHashCode(face))).size !== selected.length)
      throw new Error("The offset would merge selected faces. Reduce the distance.");
    const remap = remapRolesByGeometry(base, solid, baseRoles, moved);
    return { solid, roles: adoptUnnamedFaces(solid, remap, feature.featureId, "offset") };
  } catch (error) {
    if (solid !== base) solid.delete();
    throw error;
  }
}

type OffsetSurface =
  | ({ kind: "plane"; original: Face } & OffsetPlane)
  | {
      kind: "cylinder";
      axis: NonNullable<ReturnType<typeof faceAxis>>;
      radius: number;
      radialSign: number;
      lo: number;
      hi: number;
    };

function offsetSurface(face: Face): OffsetSurface {
  if (String(faceGeomType(face)).toUpperCase().includes("PLANE"))
    return { kind: "plane", original: face, ...facePlane(face) };
  const axis = faceAxis(face);
  const { radius, radialSign } = cylinderHint(face);
  if (!axis || radius === undefined || !radialSign)
    throw new Error("The cylindrical wall has no stable axis or radius.");
  const [lo, hi] = faceAxialExtent(face, axis);
  const area = 2 * Math.PI * radius * (hi - lo);
  if (Math.abs((captureHint(face).area ?? 0) - area) > 1e-5 * Math.max(1, area))
    throw new Error(
      "Select full cylindrical walls together. Offset a partial cylinder separately.",
    );
  return { kind: "cylinder", axis, radius, radialSign, lo, hi };
}

function uniqueOffsetFace(solid: Solid, surface: OffsetSurface, distance: number): Face {
  const tol = 1e-5;
  const matches = (getFaces(solid) as Face[]).filter((face) => {
    const type = String(faceGeomType(face)).toUpperCase();
    if (surface.kind === "plane") {
      if (!type.includes("PLANE")) return false;
      const plane = facePlane(face);
      return (
        dot(plane.normal, surface.normal) > 1 - 1e-9 &&
        Math.abs(dot(surface.normal, faceCenter(face)) - surface.d - distance) < tol
      );
    }
    if (!type.includes("CYL")) return false;
    const axis = faceAxis(face);
    if (!axis || Math.abs(dot(axis.direction, surface.axis.direction)) < 1 - 1e-9) return false;
    const delta = add(axis.origin, scale(surface.axis.origin, -1));
    if (Math.hypot(...cross3(delta, surface.axis.direction)) > tol) return false;
    const { radius, radialSign } = cylinderHint(face);
    if (
      radius === undefined ||
      radialSign !== surface.radialSign ||
      Math.abs(radius - surface.radius - distance * radialSign) > tol
    )
      return false;
    const [lo, hi] = faceAxialExtent(face, surface.axis);
    const area = 2 * Math.PI * radius * (hi - lo);
    return (
      Math.abs(lo - surface.lo) < tol &&
      Math.abs(hi - surface.hi) < tol &&
      Math.abs((captureHint(face).area ?? 0) - area) <= 1e-5 * Math.max(1, area)
    );
  });
  if (surface.kind === "plane" && matches.length > 1) {
    // Separate coplanar pocket floors by their trimmed footprint. An edge or
    // vertex contact alone does not identify a face after adjacent walls move.
    const delta = scale(surface.normal, distance);
    return withScope(scope => {
      const footprint = scope.track(translate(surface.original, delta));
      const handle = kernelAdapter!.shapeId(footprint.wrapped) as ShapeHandle;
      const overlaps = matches.filter(face => {
        const common = rawKernel!.common(handle, kernelAdapter!.shapeId(face.wrapped) as ShapeHandle);
        try { return rawKernel!.getSurfaceArea(common) > tol * tol; }
        finally { rawKernel!.release(common); }
      });
      if (overlaps.length === 1) return overlaps[0]!;
      throw new Error("The moved footprint no longer identifies one pocket face. Reduce the distance or offset these faces separately.");
    });
  }
  if (matches.length !== 1)
    throw new Error(
      "The offset cannot keep each selected face distinct. Reduce the distance or offset these faces separately.",
    );
  return matches[0]!;
}

type PlanarOffsetInput = { face: Face; normal: Vec3; center: Vec3; hash: number };
function buildPlanarOffset(
  feature: KernelOffsetFaceFeature,
  base: Solid,
  baseRoles: RoleTable,
  faces: Face[],
) {
  const solid = movePlanarFaces(feature.distance, base, faces);
  try {
    const inputs = faces.map((face) => ({
      face,
      normal: facePlane(face).normal,
      center: faceCenter(face),
      hash: getHashCode(face),
    }));
    const remap = remapRolesByGeometry(base, solid, baseRoles);
    return {
      solid,
      roles: transferOffsetRoles(
        solid,
        remap,
        baseRoles,
        inputs,
        feature.distance,
        feature.featureId,
      ),
    };
  } catch (error) {
    solid.delete();
    throw error;
  }
}

function movePlanarFaces(distance: number, base: Solid, resolvedFaces: Face[]): Solid {
  const selected = resolvedFaces.map(face => ({
    face, normal: facePlane(face).normal, hasSlantedPlane: false,
  }));
  for (const entry of selected) {
    let hasSlantedPlane = false;
    for (const neighbour of adjacentFaces(base, entry.face as Face)) {
      const type = String(faceGeomType(neighbour)).toUpperCase();
      if (type.includes("PLANE")) {
        const normal = unit(normalAt(neighbour, faceCenter(neighbour)));
        if (Math.abs(dot(normal, entry.normal)) > 0.01) hasSlantedPlane = true;
        continue;
      }
      if (type.includes("CYL")) {
        const axis = faceAxis(neighbour);
        if (!axis || Math.abs(dot(unit(axis.direction), entry.normal)) < 0.99) {
          throw new Error(
            tangentNeighbour(
              entry.face as Parameters<typeof captureHint>[0],
              neighbour as Parameters<typeof captureHint>[0],
            )
              ? offsetTangentFilletMessage()
              : offsetHorizontalCylinderMessage(),
          );
        }
        continue;
      }
      throw new Error(
        offsetCurvedNeighbourMessage(String(faceGeomType(neighbour))),
      );
    }
    entry.hasSlantedPlane = hasSlantedPlane;
  }

  let solid = base;
  try {
    for (const entry of selected) {
      const tool =
        entry.hasSlantedPlane
          ? buildPlanarMoveTool(
              base,
              entry.face,
              entry.normal,
              distance,
            )
          : unwrap(
              extrude(
                entry.face as unknown as Parameters<typeof extrude>[0],
                scale(entry.normal, distance),
              ),
            );
      try {
        const next = unwrap(distance > 0 ? fuse(solid, tool) : cut(solid, tool));
        if (solid !== base) solid.delete();
        solid = next;
      } finally {
        tool.delete();
      }
    }

    if (isEmpty(solid)) {
      throw new Error("The offset removes the whole body.");
    }
    if (getSolids(solid).length !== 1) {
      throw new Error("The offset did not produce a single body.");
    }
    if (!isValid(solid)) {
      throw new Error("The offset did not produce a valid closed body.");
    }
    // A boolean splits same-domain faces at the old boundary. Unify them so a
    // simple offset keeps its face count. Retain the boolean result if the merge fails validation.
    const merged = mergeSameDomain(solid);
    if (merged) {
      if (
        isValid(merged) &&
        getFaces(merged).length <= getFaces(solid).length
      ) {
        if (solid !== base) solid.delete();
        solid = merged;
      } else {
        merged.delete();
      }
    }
    const before = unwrap(measureVolume(base));
    const after = unwrap(measureVolume(solid));
    if (Math.abs(after - before) < 1e-6) {
      throw new Error("The offset did not change the body.");
    }

    return solid;
  } catch (error) {
    if (solid !== base) solid.delete();
    throw error;
  }
}

/** Carry a moved face's role onto the face the boolean created at its new plane. */
type MutableRoleTable = Map<string, Map<string, number[]>>;

function transferOffsetRoles(
  post: Solid,
  remap: RoleRemap,
  baseRoles: RoleTable,
  selected: ReadonlyArray<PlanarOffsetInput>,
  distance: number,
  featureId: string,
): RoleTable {
  const next: MutableRoleTable = new Map();
  for (const [origin, roleMap] of remap.roles) {
    const copy = new Map<string, number[]>();
    for (const [role, hashes] of roleMap) copy.set(role, [...hashes]);
    next.set(origin, copy);
  }
  const claimed = new Set(remap.claimed);
  const postFaces = getFaces(post) as Array<Parameters<typeof captureHint>[0]>;

  for (const entry of selected) {
    const owners: Array<{ origin: string; role: string }> = [];
    for (const [origin, roleMap] of baseRoles) {
      for (const [role, hashes] of roleMap) {
        if (hashes.includes(entry.hash)) owners.push({ origin, role });
      }
    }
    if (owners.length === 0) continue;

    const predicted = add(entry.center, scale(entry.normal, distance));
    const expectedPlane = dot(entry.normal, predicted);
    let best: { hash: number; score: number } | null = null;
    for (const candidate of postFaces) {
      const hash = getHashCode(candidate);
      if (claimed.has(hash)) continue;
      const type = String(faceGeomType(candidate as Face)).toUpperCase();
      if (!type.includes("PLANE")) continue;
      const center = faceCenter(candidate as Face);
      if (
        Math.abs(dot(unit(normalAt(candidate as Face, center)), entry.normal)) <
        0.999
      ) {
        continue;
      }
      // The moved plane is the hard identity; the outline may grow or shrink
      // when a slanted neighbour is followed, so area is not a filter.
      if (Math.abs(dot(entry.normal, center) - expectedPlane) > 0.05) {
        continue;
      }
      const delta = add(center, scale(predicted, -1));
      const score = Math.hypot(delta[0], delta[1], delta[2]);
      if (!best || score < best.score) best = { hash, score };
    }
    if (!best) continue;
    for (const owner of owners) {
      const roleMap = next.get(owner.origin) ?? new Map<string, number[]>();
      const hashes = roleMap.get(owner.role) ?? [];
      if (!hashes.includes(best.hash)) hashes.push(best.hash);
      roleMap.set(owner.role, hashes);
      next.set(owner.origin, roleMap);
    }
    claimed.add(best.hash);
  }

  const featureRoles = new Map<string, number[]>();
  let anonymous = 0;
  for (const face of postFaces) {
    const hash = getHashCode(face);
    if (claimed.has(hash)) continue;
    featureRoles.set(`offset:face_${anonymous++}`, [hash]);
    claimed.add(hash);
  }
  if (featureRoles.size > 0) next.set(featureId, featureRoles);
  return next;
}

function unit(value: Vec3): Vec3 {
  const length = Math.hypot(value[0], value[1], value[2]);
  return length > 0 ? [value[0] / length, value[1] / length, value[2] / length] : [0, 0, 1];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function scale(value: Vec3, factor: number): Vec3 {
  return [value[0] * factor, value[1] * factor, value[2] * factor];
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

type MissingInputs = Pick<FeatureBuildStatus, "missingFaceKeys" | "missingEdgeKeys" | "missingBodyId">;

class UnresolvedInputs extends Error {
  readonly inputs: MissingInputs;
  constructor(message: string, inputs: MissingInputs) {
    super(message);
    this.inputs = inputs;
  }
}

function resolveInputFaces(
  refs: readonly TopoRef[], base: Solid, roles: RoleTable,
  upstream: readonly FeatureBuildStatus[], message: string,
): Face[] {
  const faces: Face[] = [];
  const missing: string[] = [];
  for (const ref of refs) {
    if (upstream.some(step => step.featureId === bodyCreatorId(ref.source) && step.status !== "ok")) {
      missing.push(faceRefKey(ref));
      continue;
    }
    const resolved = resolveFaceOnSolid(base, roles, ref);
    if ("broken" in resolved) missing.push(faceRefKey(ref));
    else faces.push(resolved.face as Face);
  }
  if (missing.length) throw new UnresolvedInputs(message, { missingFaceKeys: missing });
  return faces;
}

/** Hollow a revolved section while preserving wall clearance around its through cuts. */
function shellTurn(body: BodyState, opening: Face, thickness: number): Solid | undefined {
  if (!body.turn || !rawKernel || !kernelAdapter ||
      body.turn.tools.some(step => step.operation !== "cut" || step.params.end !== "throughAll")) return;
  const kernel = rawKernel;
  const chamber = revolvedCavity(kernel, body.turn.params, captureHint(opening), thickness);
  if (chamber === undefined) return;
  let cavity = chamber;
  try {
    for (const { params: cut } of body.turn.tools) {
      using tool = buildSolid(cut, body.solid);
      const expanded = kernel.offset(kernelAdapter.shapeId(tool.wrapped) as ShapeHandle, thickness, 1e-4);
      try {
        const trimmed = kernel.cut(cavity, expanded);
        kernel.release(cavity);
        cavity = trimmed;
      } finally {
        kernel.release(expanded);
      }
    }
    if (kernel.subShapeCount(cavity, "solid") !== 1 || !kernel.isValid(cavity))
      throw new Error("The thickness leaves no single connected cavity at this opening.");
    const hollow = kernel.cut(kernelAdapter.shapeId(body.solid.wrapped) as ShapeHandle, cavity);
    if (kernel.subShapeCount(hollow, "solid") !== 1 || kernel.subShapeCount(hollow, "shell") !== 1 || !kernel.isValid(hollow)) {
      kernel.release(hollow);
      throw new Error("The cavity could not be opened at this thickness.");
    }
    return castShape(kernelAdapter.adoptShape(hollow)) as Solid;
  } finally {
    kernel.release(cavity);
  }
}

/** Subtract the inward parallel solid. A sealed cavity has a separate inner shell. */
function closedShell(base: Solid, thickness: number): Solid {
  if (!rawKernel || !kernelAdapter) throw new Error("The shell kernel is unavailable.");
  const kernel = rawKernel;
  const outer = kernelAdapter.shapeId(base.wrapped) as ShapeHandle;
  const inner = kernel.offset(outer, -thickness, 1e-5, JoinType.Intersection);
  try {
    if (kernel.subShapeCount(inner, "solid") !== 1 || !kernel.isValid(inner) || kernel.getVolume(inner) <= 1e-8)
      throw new Error("This wall thickness leaves no valid closed cavity.");
    const hollow = kernel.cut(outer, inner);
    try {
      const expected = kernel.getVolume(outer) - kernel.getVolume(inner);
      if (kernel.subShapeCount(hollow, "solid") !== 1 || kernel.subShapeCount(hollow, "shell") !== kernel.subShapeCount(outer, "shell") + 1 ||
          !kernel.isValid(hollow) || Math.abs(kernel.getVolume(hollow) - expected) > Math.max(1e-6, expected * 1e-7))
        throw new Error("The cavity crosses the outer wall. Try a thinner wall.");
      const [solid] = kernel.getSubShapes(hollow, "solid");
      return castShape(kernelAdapter.adoptShape(solid!)) as Solid;
    } finally { kernel.release(hollow); }
  } finally { kernel.release(inner); }
}

/**
 * Hollow the current body, removing `faces` as openings. OCCT offsets the
 * remaining faces inward by `thickness`; the outer faces keep their roles, and
 * the new inner/rim faces are named under the feature so the step highlight and
 * downstream picks work.
 */
function buildShellFeature(
  feature: KernelShellFeature,
  body: BodyState,
  upstream: readonly FeatureBuildStatus[],
): { solid: Solid; roles: RoleTable } {
  const { solid: base, roles: baseRoles } = body;
  const thickness = feature.thickness;
  if (!Number.isFinite(thickness) || thickness <= 0) {
    throw new Error("Shell thickness must be greater than zero.");
  }
  if (feature.targetBodyId) {
    const solid = closedShell(base, thickness);
    const remap = remapRolesByGeometry(base, solid, baseRoles);
    return { solid, roles: adoptUnnamedFaces(solid, remap, feature.featureId, "shell") };
  }
  if (feature.faces.length === 0) {
    throw new Error("Select at least one face to open.");
  }

  const openFaces = resolveInputFaces(feature.faces, base, baseRoles, upstream,
    "A shell opening is missing on the input body. Reselect or remove each lost face.");

  const result = shellWithEvolution(base as ValidSolid, openFaces, thickness);
  const solid = result.ok ? result.value.shape as Solid :
    openFaces.length === 1 ? shellTurn(body, openFaces[0]!, thickness) : undefined;
  if (!solid) throw new Error("The kernel could not form an inward wall at this thickness. Try a thinner wall or a different opening.");
  // OCCT silently returns a *larger* solid when the wall is thicker than the
  // body can absorb (e.g. 50 mm on a 12 mm plate). A shell only removes
  // material and never grows the body, so reject that result explicitly.
  const before = getBounds(base);
  const after = getBounds(solid);
  const grew =
    unwrap(measureVolume(solid)) >=
    unwrap(measureVolume(base)) - 1e-6;
  const outside =
    after.xMin < before.xMin - 1e-3 ||
    after.xMax > before.xMax + 1e-3 ||
    after.yMin < before.yMin - 1e-3 ||
    after.yMax > before.yMax + 1e-3 ||
    after.zMin < before.zMin - 1e-3 ||
    after.zMax > before.zMax + 1e-3;
  if (grew || outside) {
    solid.delete();
    throw new Error("The shell thickness is too large for this body.");
  }
  const remap = remapRolesByGeometry(base, solid, baseRoles);
  const roles = adoptUnnamedFaces(
    solid,
    remap,
    feature.featureId,
    "shell",
  );
  return { solid, roles };
}

/** Name the inner and rim faces a shell generated under its feature step. */
function adoptUnnamedFaces(
  post: Solid,
  remap: RoleRemap,
  featureId: string,
  prefix: "shell" | "offset",
): RoleTable {
  const claimed = new Set(remap.claimed);
  const featureRoles = new Map<string, number[]>();
  let anonymous = 0;
  for (const face of getFaces(post) as Array<Parameters<typeof captureHint>[0]>) {
    const hash = getHashCode(face);
    if (claimed.has(hash)) continue;
    featureRoles.set(`${prefix}:face_${anonymous++}`, [hash]);
    claimed.add(hash);
  }
  if (featureRoles.size === 0) return remap.roles;
  const next = new Map(remap.roles);
  next.set(featureId, featureRoles);
  return next;
}

/**
 * Resolve one face ref on a solid, with the same exact-role-first and
 * geometric-fallback policy the projected references use.
 */
function resolveFaceOnSolid(
  solid: Shape3D,
  roles: RoleTable,
  ref: TopoRef,
):
  | { face: Parameters<typeof captureHint>[0] }
  | { broken: "deleted" | "ambiguous" | "not-found" } {
  try {
    const resolved = resolveRef(
      {
        origin: ref.source,
        role: ref.role,
        hint: {
          entityType: "face",
          ...(ref.hint.normal ? { normal: ref.hint.normal } : {}),
          ...(ref.hint.centroid ? { centroid: ref.hint.centroid } : {}),
          ...(ref.hint.area !== undefined ? { area: ref.hint.area } : {}),
        },
      },
      roles,
      solid,
    );
    let face: Parameters<typeof captureHint>[0] | null =
      "face" in resolved ? resolved.face : null;
    if (face) {
      const hint = captureHint(face);
      if (
        !hint.normal ||
        !hintAgrees(ref, {
          normal: hint.normal,
          centroid: hint.centroid,
          area: hint.area,
        })
      ) {
        face = null;
      }
    }
    if (!face) {
      const fallback = matchFaceByHint(solid, ref);
      if (!fallback) {
        return { broken: "face" in resolved ? "ambiguous" : resolved.reason };
      }
      face = fallback;
    }
    return { face };
  } catch {
    return { broken: "not-found" };
  }
}

/** Resolve an edge as the shared boundary of its two recorded faces. */
function resolveEdgeOnSolid(
  solid: Shape3D,
  roles: RoleTable,
  ref: EdgeRef,
): ResolvedEdge | { broken: string } {
  const a = resolveFaceOnSolid(solid, roles, ref.faces[0]);
  const b = resolveFaceOnSolid(solid, roles, ref.faces[1]);
  if ("broken" in a || "broken" in b) {
    return {
      broken:
        "The selected edge no longer exists on this body. Remove it from the selection and pick a replacement.",
    };
  }
  const candidates: Edge[] = [];
  const seen = new Set<number>();
  for (const edge of sharedEdges(a.face as Face, b.face as Face)) {
    const hash = getHashCode(edge);
    if (seen.has(hash)) continue;
    seen.add(hash);
    candidates.push(edge);
  }
  if (candidates.length === 0) {
    return {
      broken:
        "The selected edge no longer exists on this body. Remove it from the selection and pick a replacement.",
    };
  }
  if (candidates.length === 1) {
    return { edge: candidates[0]!, faces: [a.face as Face, b.face as Face] };
  }
  const edge = pickEdgeByHint(candidates, ref);
  if (!edge) {
    for (const candidate of candidates) candidate.delete();
    return {
      broken:
        "The selected edge is ambiguous on the current body; reselect a single edge.",
    };
  }
  for (const candidate of candidates) {
    if (candidate !== edge) candidate.delete();
  }
  return { edge, faces: [a.face as Face, b.face as Face] };
}

/** Pick the edge closest to the captured midpoint/length, or nothing on a tie. */
function pickEdgeByHint(edges: readonly Edge[], ref: EdgeRef): Edge | null {
  if (ref.hint.length === undefined && ref.hint.midpoint === undefined) {
    return null;
  }
  let best: Edge | null = null;
  let bestScore = Infinity;
  let secondScore = Infinity;
  for (const edge of edges) {
    let score = 0;
    if (ref.hint.length !== undefined) {
      score += Math.abs(curveLength(edge) - ref.hint.length);
    }
    if (ref.hint.midpoint) {
      const points = verticesOfEdge(edge).map((vertex) =>
        vertexPosition(vertex as Parameters<typeof vertexPosition>[0]),
      );
      if (points.length > 0) {
        const midpoint = points.reduce(
          (sum, point) => [
            sum[0] + point[0] / points.length,
            sum[1] + point[1] / points.length,
            sum[2] + point[2] / points.length,
          ],
          [0, 0, 0] as [number, number, number],
        );
        score += Math.hypot(
          midpoint[0] - ref.hint.midpoint[0],
          midpoint[1] - ref.hint.midpoint[1],
          midpoint[2] - ref.hint.midpoint[2],
        );
      }
    }
    if (score < bestScore) {
      secondScore = bestScore;
      bestScore = score;
      best = edge;
    } else if (score < secondScore) {
      secondScore = score;
    }
  }
  if (!best || secondScore - bestScore < 1e-6) return null;
  return best;
}

interface RoleRemap {
  roles: RoleTable;
  /** Pre-fillet face hash -> the result face that geometrically continues it. */
  faceMap: Map<number, Face | null>;
  /** Result face hashes already accounted for by a carried-over role. */
  claimed: Set<number>;
}

/**
 * Re-derive every existing face role on the filleted result. Fillets trim the
 * adjacent faces without reporting an evolution, so hash lineage is lost;
 * surface type + normal + sampled containment reattaches each old role to the
 * trimmed face it became.
 */
function remapRolesByGeometry(
  pre: Solid,
  post: Solid,
  roles: RoleTable,
  moved?: ReadonlyMap<number, Face>,
): RoleRemap {
  type Face3D = Parameters<typeof captureHint>[0];
  const preFaces = getFaces(pre) as Face3D[];
  const postFaces = getFaces(post) as Face3D[];
  const faceMap = new Map<number, Face | null>();
  const claimed = new Set<number>();

  for (const preFace of preFaces) {
    const preHash = getHashCode(preFace);
    if (faceMap.has(preHash)) continue;
    const match = moved?.get(preHash) ?? matchFaceGeometrically(preFace, postFaces);
    faceMap.set(preHash, match);
    if (match) claimed.add(getHashCode(match));
  }

  const next = new Map<string, Map<string, number[]>>();
  for (const [origin, originRoles] of roles) {
    const nextRoles = new Map<string, number[]>();
    for (const [role, hashes] of originRoles) {
      const mapped: number[] = [];
      for (const hash of hashes) {
        const face = faceMap.get(hash);
        if (!face) continue;
        const nextHash = getHashCode(face);
        if (!mapped.includes(nextHash)) mapped.push(nextHash);
      }
      if (mapped.length > 0) nextRoles.set(role, mapped);
    }
    next.set(origin, nextRoles);
  }
  return { roles: next, faceMap, claimed };
}

/** The result face that best continues a pre-face, or null if it vanished. */
function matchFaceGeometrically(
  preFace: Parameters<typeof captureHint>[0],
  candidates: ReadonlyArray<Parameters<typeof captureHint>[0]>,
): Face | null {
  const preHint = captureHint(preFace);
  const points = sampleFacePoints(preFace);
  if (points.length === 0) return null;
  let best: { face: Parameters<typeof captureHint>[0]; hits: number } | null =
    null;
  for (const candidate of candidates) {
    const hint = captureHint(candidate);
    if (preHint.surfaceType && hint.surfaceType) {
      if (String(preHint.surfaceType) !== String(hint.surfaceType)) continue;
    }
    if (preHint.normal && hint.normal) {
      const dot =
        preHint.normal[0] * hint.normal[0] +
        preHint.normal[1] * hint.normal[1] +
        preHint.normal[2] * hint.normal[2];
      if (dot < 0.9) continue;
    }
    let hits = 0;
    for (const point of points) {
      try {
        const projection = projectPointOnFace(candidate, point);
        if (!projection.ok || projection.value.distance > 0.05) continue;
        if (classifyPointOnFace(candidate, point, 0.05) === "out") continue;
        hits += 1;
      } catch {
        // Analytic projection can fail on exotic surfaces; skip the point.
      }
    }
    if (hits > 0 && (!best || hits > best.hits)) best = { face: candidate, hits };
  }
  return (best?.face as Face | undefined) ?? null;
}

/**
 * Name the faces an edge blend generated: the round/bevel between each
 * processed pair, plus anything still anonymous. They belong to the feature
 * step, so selecting it highlights them and downstream refs can point at them.
 */
function adoptBlendFaces(
  post: Solid,
  remap: RoleRemap,
  resolved: readonly ResolvedEdge[],
  featureId: string,
  kind: "fillet" | "chamfer",
): RoleTable {
  type Face3D = Parameters<typeof captureHint>[0];
  const claimed = new Set(remap.claimed);
  const featureRoles = new Map<string, number[]>();

  resolved.forEach((entry, index) => {
    const postA = remap.faceMap.get(getHashCode(entry.faces[0]));
    const postB = remap.faceMap.get(getHashCode(entry.faces[1]));
    if (!postA || !postB) return;
    const adjacentToA = new Set(
      adjacentFaces(post, postA).map((face) => getHashCode(face)),
    );
    const generate = adjacentFaces(post, postB)
      .map((face) => getHashCode(face))
      .filter((hash) => adjacentToA.has(hash) && !claimed.has(hash));
    if (generate.length === 0) return;
    featureRoles.set(`${kind}:round_${index}`, generate);
    for (const hash of generate) claimed.add(hash);
  });

  let anonymous = 0;
  for (const face of getFaces(post) as Face3D[]) {
    const hash = getHashCode(face);
    if (claimed.has(hash)) continue;
    featureRoles.set(`${kind}:face_${anonymous++}`, [hash]);
    claimed.add(hash);
  }

  if (featureRoles.size === 0) return remap.roles;
  const next = new Map(remap.roles);
  next.set(featureId, featureRoles);
  return next;
}

function buildRevolveSolid(params: RevolveParams, spatial?: { z: number; dz: number }): Solid {
  if (!Number.isFinite(params.angle) || params.angle < 1 || params.angle > 360) {
    throw new Error("Revolve angle must be between 1° and 360°.");
  }
  if (params.regions.length === 0) {
    throw new Error("Select at least one profile region.");
  }
  for (const region of params.regions) validateRegion(region);

  const angle =
    (params.angle * Math.PI) / 180 * (params.direction === "cw" ? -1 : 1);
  const axis: [number, number, number] = [
    params.axis.direction[0],
    params.axis.direction[1],
    spatial?.dz ?? 0,
  ];
  const at: [number, number, number] = [
    params.axis.at[0],
    params.axis.at[1],
    spatial?.z ?? 0,
  ];

  return withScope((scope) => {
    const solids = params.regions.map((region) => {
      const outerWire = scope.track(toWire(region.outer));
      const holeWires = region.holes.map((hole) => scope.track(toWire(hole)));
      const profile = scope.track(unwrap(face(outerWire)));
      const withHoles =
        holeWires.length > 0
          ? scope.track(addHoles(profile, holeWires))
          : profile;
      return scope.track(
        unwrap(
          revolve(withHoles as unknown as Parameters<typeof revolve>[0], {
            axis,
            at,
            angle,
          }),
        ) as Solid,
      );
    });
    const solid =
      solids.length === 1 ? solids[0]! : scope.track(unwrap(fuseAll(solids)));
    if (spatial && (!isValid(solid) || unwrap(measureVolume(solid)) <= 1e-8)) throw new Error("This profile does not sweep a valid solid around the selected axis.");
    const local = unwrap(clone(solid));
    if (!params.frame) return local;
    const moved = unwrap(applyMatrix(local, frameMatrix(params.frame)));
    local.delete();
    return moved;
  });
}

function buildSolid(params: ExtrudeParams, base: Solid | null): Solid {
  if (
    params.end !== "throughAll" &&
    (!Number.isFinite(params.height) || params.height <= 0)
  ) {
    throw new Error("Extrude height must be greater than zero.");
  }
  if (params.regions.length === 0) {
    throw new Error("Select at least one profile region.");
  }
  for (const region of params.regions) validateRegion(region);

  const frame = params.frame;
  let startZ = params.startOffset ?? 0;
  let totalHeight = params.height;
  if (params.end === "throughAll") {
    if (!base) throw new Error("Through-all needs an existing body to cut.");
    const extent = frame
      ? extentAlongFrame(base, frame)
      : { min: getBounds(base).zMin, max: getBounds(base).zMax };
    const span = Math.max(extent.max - extent.min, 1);
    const margin = Math.max(5, span * 0.1);
    startZ = extent.min - margin;
    totalHeight = span + margin * 2;
  } else if (params.symmetric) {
    startZ -= params.height / 2;
    totalHeight = params.height;
  }

  return withScope((scope) => {
    const solids = params.regions.map((region) => {
      const outerWire = scope.track(toWire(region.outer));
      const holeWires = region.holes.map((hole) => scope.track(toWire(hole)));
      const profile = scope.track(unwrap(face(outerWire)));
      const withHoles =
        holeWires.length > 0 ? scope.track(addHoles(profile, holeWires)) : profile;
      const placed =
        startZ === 0
          ? withHoles
          : scope.track(translate(withHoles, [0, 0, startZ]));
      return scope.track(unwrap(extrude(placed, [0, 0, totalHeight])));
    });
    const solid =
      solids.length === 1
        ? solids[0]!
        : scope.track(unwrap(fuseAll(solids)));
    // The scope disposes the inputs and the original solid; the caller owns the
    // clone independently, which is what the prefix cache retains.
    const local = unwrap(clone(solid));
    if (!frame) return local;
    const moved = unwrap(applyMatrix(local, frameMatrix(frame)));
    local.delete();
    return moved;
  });
}

function frameMatrix(frame: PlaneFrame): Matrix4x4 {
  const { origin, normal, xAxis, yAxis } = frame;
  return [
    [xAxis[0], yAxis[0], normal[0], origin[0]],
    [xAxis[1], yAxis[1], normal[1], origin[1]],
    [xAxis[2], yAxis[2], normal[2], origin[2]],
    [0, 0, 0, 1],
  ];
}

/** Body extent along the thread's plane normal, relative to its origin. */
function extentAlongFrame(
  solid: Solid,
  frame: PlaneFrame,
): { min: number; max: number } {
  const bounds = getBounds(solid);
  const { origin, normal } = frame;
  let min = Infinity;
  let max = -Infinity;
  for (const x of [bounds.xMin, bounds.xMax]) {
    for (const y of [bounds.yMin, bounds.yMax]) {
      for (const z of [bounds.zMin, bounds.zMax]) {
        const distance =
          (x - origin[0]) * normal[0] +
          (y - origin[1]) * normal[1] +
          (z - origin[2]) * normal[2];
        if (distance < min) min = distance;
        if (distance > max) max = distance;
      }
    }
  }
  return Number.isFinite(min) && Number.isFinite(max)
    ? { min, max }
    : { min: 0, max: 1 };
}

/** Mesh the diff language for a previewed join/cut/intersect. */
function buildBooleanDiff(
  before: Solid,
  tool: Solid,
  after: Solid,
  operation: "join" | "cut" | "intersect",
): BodyDiff | null {
  let added: Solid | null = null;
  let removed: Solid | null = null;
  let ghost: Solid | null = null;
  let ghostA: Solid | null = null;
  let ghostB: Solid | null = null;
  try {
    if (operation === "join") {
      added = unwrap(cut(tool, before)) as Solid;
    } else if (operation === "cut") {
      removed = unwrap(cut(before, after)) as Solid;
      ghost = unwrap(cut(tool, after)) as Solid;
    } else {
      ghostA = unwrap(cut(before, after)) as Solid;
      ghostB = unwrap(cut(tool, after)) as Solid;
      if (isEmpty(ghostA)) {
        ghost = ghostB;
        ghostB = null;
      } else if (isEmpty(ghostB)) {
        ghost = ghostA;
        ghostA = null;
      } else {
        ghost = unwrap(fuse(ghostA, ghostB)) as Solid;
      }
    }
    const result: BodyDiff = {
      added: added && !isEmpty(added) ? diffMesh(added) : null,
      removed: removed && !isEmpty(removed) ? diffMesh(removed) : null,
      ghost: ghost && !isEmpty(ghost) ? diffMesh(ghost) : null,
    };
    return result.added || result.removed || result.ghost ? result : null;
  } catch {
    return null;
  } finally {
    added?.delete();
    removed?.delete();
    ghost?.delete();
    ghostA?.delete();
    ghostB?.delete();
  }
}

/**
 * Mesh the two sides of an offset preview: material the result adds over the
 * prefix and material it removes. Empty sides are omitted.
 */
function buildOffsetDiff(before: Solid, after: Solid): BodyDiff | null {
  let added: Solid | null = null;
  let removed: Solid | null = null;
  try {
    added = unwrap(cut(after, before)) as Solid;
    removed = unwrap(cut(before, after)) as Solid;
    const result: BodyDiff = {
      added: diffMesh(added),
      removed: diffMesh(removed),
    };
    return result.added || result.removed ? result : null;
  } catch {
    return null;
  } finally {
    added?.delete();
    removed?.delete();
  }
}

function diffMesh(solid: Solid): DiffMesh | null {
  try {
    if (isEmpty(solid)) return null;
    clearMeshCache();
    const mesh = shape(solid).mesh({ tolerance: 0.05 });
    const data = toBufferGeometryData(mesh);
    if (data.index.length === 0) return null;
    return {
      positions: data.position,
      normals: data.normal,
      indices: data.index,
    };
  } catch {
    return null;
  }
}

/** Project a built prefix from the same front quarter as the workshop camera. */
function stepDrawingPath(kernel: OcctKernel, handle: ShapeHandle): string | null {
  const projected = kernel.projectEdges(handle, { x: 0, y: 0, z: 0 },
    { x: 0.75, y: -1.15, z: 0.7 }, { x: 1.15, y: 0.75, z: 0 });
  try {
    const lines = [projected.visibleOutline, projected.visibleSharp, projected.visibleSmooth]
      .filter(id => id !== 0)
      .map(id => kernel.wireframe(id));
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (const { points } of lines) {
      for (let i = 0; i < points.length; i += 3) {
        left = Math.min(left, points[i]!);
        right = Math.max(right, points[i]!);
        bottom = Math.min(bottom, points[i + 1]!);
        top = Math.max(top, points[i + 1]!);
      }
    }
    if (!Number.isFinite(left)) return null;
    const scale = Math.min(58 / Math.max(right - left, 1e-6), 28 / Math.max(top - bottom, 1e-6));
    const path: string[] = [];
    for (const { points, edgeGroups } of lines) {
      for (let i = 0; i < edgeGroups.length; i += 3) {
        const start = edgeGroups[i]!, end = start + edgeGroups[i + 1]!;
        for (let j = start; j < end; j += 3) {
          const x = 33 + scale * (points[j]! - (left + right) / 2);
          const y = 18 - scale * (points[j + 1]! - (top + bottom) / 2);
          path.push(`${j === start ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
        }
      }
    }
    return path.join("") || null;
  } finally {
    for (const id of Object.values(projected)) if (id) kernel.release(id);
  }
}

function meshSolid(solid: Solid, roles: RoleTable, timings?: MeshTimings): BodyMesh {
  let startTime = timings ? performance.now() : 0;
  function record(phase: keyof MeshTimings) {
    if (!timings) return;
    const now = performance.now();
    timings[phase] += now - startTime;
    startTime = now;
  }
  // A cached solid may still own mesh arrays whose buffers were transferred to
  // the main thread on a previous request. Force a fresh tessellation.
  clearMeshCache();
  const mesh = shape(solid).mesh({ tolerance: displayTolerance });
  const data = toBufferGeometryData(mesh);
  record("faceMs");
  // Use the very same polygon as the shaded face. An independently sampled
  // chord can pass behind a convex face and disappear in the depth test.
  if (!rawKernel || !kernelAdapter) throw new Error("The kernel is not ready.");
  const handle = kernelAdapter.shapeId(solid.wrapped) as ShapeHandle;
  const wireframe = rawKernel.wireframe(handle, { source: "triangulation", deflection: displayTolerance });
  record("edgeMs");
  const volume = unwrap(measureVolume(solid));
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < data.position.length; i += 3) {
    const x = data.position[i]!;
    const y = data.position[i + 1]!;
    const z = data.position[i + 2]!;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const bodies = getSolids(solid).length;
  const shells = getShells(solid).length;
  const valid = isValid(solid);
  record("healthMs");
  const earlierSources = new Map<TopoRef, string>();
  const refs = topoRefs(solid, roles, earlierSources);
  const edgeRefs = topoEdgeRefs(solid, refs);
  const faceGroups = mesh.faceGroups.map((group) => {
    const ref = refs.get(group.faceId);
    return {
      start: group.start,
      count: group.count,
      faceId: group.faceId,
      origin: group.origin,
      ...(ref ? { ref, geometrySource: earlierSources.get(ref) } : {}),
    };
  });
  const faceKeys = new Set(
    faceGroups.map((group) =>
      group.ref ? faceRefKey(group.ref) : `face:${group.faceId}`,
    ),
  );

  record("pickMs");
  const edgePositions: number[] = [];
  const edgeGroups: BodyMesh["edgeGroups"] = [];
  const { points, edgeGroups: groups } = wireframe;
  // OCCT gives each polyline's float offset, float count and edge hash.
  for (let i = 0; i < groups.length; i += 3) {
    const first = groups[i]!;
    const end = first + groups[i + 1]!;
    const edgeId = groups[i + 2]!;
    const ref = edgeRefs.get(edgeId);
    if (!ref) continue;
    const [a, b] = ref.faces;
    // topoRefs shares one canonical ref across a same-surface seam. Distinct
    // faces can inherit the same history role and still have a real rim.
    if (a === b) continue;
    const start = edgePositions.length / 6;
    for (let j = first + 3; j < end; j += 3) {
      edgePositions.push(
        points[j - 3]!, points[j - 2]!, points[j - 1]!,
        points[j]!, points[j + 1]!, points[j + 2]!,
      );
    }
    const count = edgePositions.length / 6 - start;
    if (count > 0) {
      const closed = count > 2 && Math.hypot(points[first]! - points[end - 3]!,
        points[first + 1]! - points[end - 2]!, points[first + 2]! - points[end - 1]!) < 1e-6;
      const geometrySources: [string, string] | undefined = earlierSources.has(a) || earlierSources.has(b)
        ? [earlierSources.get(a) ?? a.source, earlierSources.get(b) ?? b.source] : undefined;
      edgeGroups.push({ start, count, edgeId, ref, closed, geometrySources });
    }
  }
  const segments = new Float32Array(edgePositions);
  record("edgeMs");
  return {
    positions: data.position,
    normals: data.normal,
    indices: data.index,
    faceGroups,
    edgePositions: segments,
    edgeGroups,
    stats: {
      faces: faceKeys.size,
      edges: edgeGroups.length,
      triangles: data.index.length / 3,
      volume,
      buildMs: 0,
      bodies,
      shells,
      valid,
      bounds: [minX, minY, minZ, maxX, maxY, maxZ],
    },
  };
}

/**
 * Turn each BREP edge into a JSON-safe ref identified by its two face roles.
 * The mesh's `edgeId` is the same `getHashCode(edge)` the kernel uses, verified
 * against `meshEdges` edge groups.
 */
function topoEdgeRefs(
  solid: Solid,
  faceRefs: ReadonlyMap<number, TopoRef>,
): Map<number, EdgeRef> {
  const refs = new Map<number, EdgeRef>();
  try {
    for (const edge of getEdges(solid)) {
      const faces = facesOfEdge(solid, edge);
      if (faces.length !== 2) continue;
      const a = faceRefs.get(getHashCode(faces[0]!));
      const b = faceRefs.get(getHashCode(faces[1]!));
      if (!a || !b) continue;
      const vertices = verticesOfEdge(edge).map((vertex) =>
        vertexPosition(vertex as Parameters<typeof vertexPosition>[0]),
      );
      const midpoint =
        vertices.length > 0
          ? vertices.reduce(
              (sum, point) => [
                sum[0] + point[0] / vertices.length,
                sum[1] + point[1] / vertices.length,
                sum[2] + point[2] / vertices.length,
              ],
              [0, 0, 0] as [number, number, number],
            )
          : undefined;
      refs.set(getHashCode(edge), {
        kind: "edge",
        faces: [a, b],
        hint: {
          entityType: "edge",
          ...(Number.isFinite(curveLength(edge))
            ? { length: curveLength(edge) }
            : {}),
          ...(midpoint
            ? { midpoint: [midpoint[0], midpoint[1], midpoint[2]] }
            : {}),
        },
      });
    }
  } catch {
    // Edge refs are additive metadata; a role failure must never break the mesh.
  }
  return refs;
}

/** Radius and inward/outward sign for a full cylindrical hole/boss wall. */
function cylinderHint(
  face: Parameters<typeof captureHint>[0],
): { radius?: number; radialSign?: 1 | -1 } {
  const type = String(faceGeomType(face as Face)).toUpperCase();
  if (!type.includes("CYL")) return {};
  const axis = faceAxis(face as Face);
  if (!axis) return {};
  const vertex = getVertices(face as Face)[0];
  if (!vertex) return {};
  const point = vertexPosition(vertex);
  const relative: Vec3 = [
    point[0] - axis.origin[0],
    point[1] - axis.origin[1],
    point[2] - axis.origin[2],
  ];
  const axial = dot(relative, axis.direction);
  const radial: Vec3 = [
    relative[0] - axis.direction[0] * axial,
    relative[1] - axis.direction[1] * axial,
    relative[2] - axis.direction[2] * axial,
  ];
  const radius = Math.hypot(radial[0], radial[1], radial[2]);
  if (!(radius > 1e-9)) return {};
  const normal = normalAt(face as Face, point);
  return {
    radius,
    radialSign: dot(normal, scale(radial, 1 / radius)) >= 0 ? 1 : -1,
  };
}

/** Same analytic surface: a split face that `unifySameDomain` left behind. */
function sameDomainFace(
  a: Parameters<typeof captureHint>[0],
  b: Parameters<typeof captureHint>[0],
): boolean {
  const typeA = String(faceGeomType(a as Face)).toUpperCase();
  const typeB = String(faceGeomType(b as Face)).toUpperCase();
  if (typeA.includes("CYL") && typeB.includes("CYL")) {
    const ca = cylinderHint(a);
    const cb = cylinderHint(b);
    if (
      ca.radius === undefined ||
      cb.radius === undefined ||
      Math.abs(ca.radius - cb.radius) > 1e-3 ||
      ca.radialSign !== cb.radialSign
    ) {
      return false;
    }
    const axisA = faceAxis(a as Face);
    const axisB = faceAxis(b as Face);
    if (!axisA || !axisB) return false;
    const directionA = unit(axisA.direction);
    const directionB = unit(axisB.direction);
    if (Math.abs(dot(directionA, directionB)) < 0.999) return false;
    const relative: Vec3 = [
      axisB.origin[0] - axisA.origin[0],
      axisB.origin[1] - axisA.origin[1],
      axisB.origin[2] - axisA.origin[2],
    ];
    const axial = dot(relative, directionA);
    const radial: Vec3 = [
      relative[0] - directionA[0] * axial,
      relative[1] - directionA[1] * axial,
      relative[2] - directionA[2] * axial,
    ];
    return Math.hypot(radial[0], radial[1], radial[2]) < 1e-3;
  }
  if (typeA.includes("PLANE") && typeB.includes("PLANE")) {
    const hintA = captureHint(a);
    const hintB = captureHint(b);
    if (
      !hintA.normal ||
      !hintB.normal ||
      !hintA.centroid ||
      !hintB.centroid ||
      Math.abs(dot(unit(hintA.normal), unit(hintB.normal))) < 0.999
    ) {
      return false;
    }
    const relative: Vec3 = [
      hintB.centroid[0] - hintA.centroid[0],
      hintB.centroid[1] - hintA.centroid[1],
      hintB.centroid[2] - hintA.centroid[2],
    ];
    return Math.abs(dot(unit(hintA.normal), relative)) < 1e-3;
  }
  return false;
}

/** Turn the propagated role table into JSON-safe refs for the final body. */
function topoRefs(solid: Solid, roles: RoleTable, earlierSources: Map<TopoRef, string>): Map<number, TopoRef> {
  const refs = new Map<number, TopoRef>();
  try {
    type Face3D = Parameters<typeof captureHint>[0];
    const faceByHash = new Map<number, Face3D>();
    for (const face of getFaces(solid)) {
      faceByHash.set(getHashCode(face), face as Face3D);
    }
    for (const [source, originRoles] of roles) {
      for (const [role, hashes] of originRoles) {
        for (const hash of hashes) {
          const face = faceByHash.get(hash);
          if (!face) continue;
          const hint = captureHint(face);
          const ref = createRef(source, role, face);
          const pickRef: TopoRef = {
            source: ref.origin,
            kind: "face",
            role: ref.role,
            hint: {
              entityType: "face",
              ...(hint.surfaceType
                ? { surfaceType: String(hint.surfaceType) }
                : {}),
              ...(hint.normal
                ? { normal: [hint.normal[0], hint.normal[1], hint.normal[2]] }
                : {}),
              ...(hint.centroid
                ? {
                    centroid: [
                      hint.centroid[0],
                      hint.centroid[1],
                      hint.centroid[2],
                    ],
                  }
                : {}),
              ...(hint.area !== undefined ? { area: hint.area } : {}),
              ...cylinderHint(face),
            },
          };
          // Roles propagate in history order. Keep the latest alias for durable picks
          // and the first surviving source for the timeline, including after several moves.
          const prior = refs.get(hash);
          if (prior) earlierSources.set(pickRef, earlierSources.get(prior) ?? prior.source);
          refs.set(hash, pickRef);
        }
      }
    }
    // `unifySameDomain` occasionally leaves one same-domain cylindrical face
    // split after a planar offset. Coalesce adjacent same-surface faces so the
    // two groups share one ref, the seam edge is hidden, and the face count is
    // the logical one. The larger face supplies the canonical role.
    const parent = new Map<number, number>();
    for (const hash of faceByHash.keys()) parent.set(hash, hash);
    const find = (hash: number): number => {
      const up = parent.get(hash);
      if (up === undefined || up === hash) {
        parent.set(hash, hash);
        return hash;
      }
      const root = find(up);
      parent.set(hash, root);
      return root;
    };
    const union = (a: number, b: number): void => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };
    for (const edge of getEdges(solid)) {
      const faces = facesOfEdge(solid, edge);
      if (faces.length !== 2) continue;
      const a = faces[0]!;
      const b = faces[1]!;
      if (
        !sameDomainFace(a as unknown as Face, b as unknown as Face)
      ) {
        continue;
      }
      union(getHashCode(a), getHashCode(b));
    }
    const groups = new Map<number, number[]>();
    for (const hash of faceByHash.keys()) {
      const root = find(hash);
      const list = groups.get(root) ?? [];
      list.push(hash);
      groups.set(root, list);
    }
    for (const hashes of groups.values()) {
      if (hashes.length < 2) continue;
      let canonical: number | null = null;
      let canonicalArea = -Infinity;
      for (const hash of hashes) {
        const ref = refs.get(hash);
        if (!ref) continue;
        const area = captureHint(faceByHash.get(hash)!).area ?? 0;
        if (area > canonicalArea) {
          canonical = hash;
          canonicalArea = area;
        }
      }
      if (canonical === null) continue;
      const ref = refs.get(canonical)!;
      for (const hash of hashes) refs.set(hash, ref);
    }
  } catch {
    // Refs are additive metadata; a role failure must never break the mesh.
  }
  return refs;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// A prefix owns references to all its bodies. Unchanged bodies are shared
// across snapshots, including when the prefix that created them is evicted.
class SolidCache {
  private entries = new Map<string, PrefixEntry>();
  private references = new Map<Solid, number>();
  private readonly limit: number;
  constructor(limit: number) {
    this.limit = limit;
  }
  get(key: string) {
    return this.entries.get(key);
  }
  set(key: string, entry: PrefixEntry): void {
    for (const { solid } of entry.bodies.values())
      this.references.set(solid, (this.references.get(solid) ?? 0) + 1);
    this.release(key);
    this.entries.set(key, entry);
  }
  private release(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    for (const { solid } of entry.bodies.values()) {
      const count = this.references.get(solid)! - 1;
      if (count) this.references.set(solid, count);
      else {
        this.references.delete(solid);
        solid.delete();
      }
    }
    this.entries.delete(key);
  }
  clear(): void {
    for (const key of this.entries.keys()) this.release(key);
  }
  trim(protectedKeys: ReadonlySet<string>): void {
    for (const key of this.entries.keys()) {
      if (this.entries.size <= this.limit) return;
      if (!protectedKeys.has(key)) this.release(key);
    }
  }
}

const solidCache = new SolidCache(24);

function toWire(loop: ProfileLoop): ClosedWire & PlanarWire {
  if (loop.kind === "circle") {
    const [cx, cy] = loop.center;
    const wire = unwrap(wireLoop([circle(loop.radius, { at: [cx, cy, 0] })]));
    return asPlanar(wire);
  }

  if (loop.kind === "path") {
    const edges = loop.segments.map((segment) => {
      if (segment.kind === "line") {
        return line([segment.a[0], segment.a[1], 0], [segment.b[0], segment.b[1], 0]);
      }
      return threePointArc(
        [segment.start[0], segment.start[1], 0],
        [segment.mid[0], segment.mid[1], 0],
        [segment.end[0], segment.end[1], 0],
      );
    });
    if (edges.length < 2) {
      throw new Error("A profile loop needs at least two edges.");
    }
    return asPlanar(unwrap(wireLoop(edges)));
  }

  if (loop.points.length < 3) {
    throw new Error("A profile loop needs at least three points.");
  }

  const points = counterClockwise(loop.points);
  const edges = points.map((point, index) => {
    const next = points[(index + 1) % points.length]!;
    return line([point[0], point[1], 0], [next[0], next[1], 0]);
  });
  return asPlanar(unwrap(wireLoop(edges)));
}

/**
 * OCCT silently produces the wrong solid when a hole crosses the outer
 * boundary (it keeps the hole's cylinder instead of the plate). Catch that
 * here with a clear message instead of showing broken geometry.
 */
function validateRegion(region: ProfileRegion): void {
  const outer = region.outer;
  if (outer.kind === "circle") {
    for (const hole of region.holes) {
      if (hole.kind === "circle") {
        const gap = Math.hypot(
          hole.center[0] - outer.center[0],
          hole.center[1] - outer.center[1],
        );
        if (gap + hole.radius >= outer.radius - 1e-6) {
          throw new Error(
            `Hole Ø${(hole.radius * 2).toFixed(1)} crosses the outer circle (clearance ${(outer.radius - gap - hole.radius).toFixed(1)} mm).`,
          );
        }
        continue;
      }
      for (const point of hole.points) {
        const distance = Math.hypot(
          point[0] - outer.center[0],
          point[1] - outer.center[1],
        );
        if (distance >= outer.radius - 1e-6) {
          throw new Error("A hole crosses the outer circle.");
        }
      }
    }
    return;
  }

  for (const hole of region.holes) {
    if (hole.kind !== "circle") {
      for (const point of hole.points) {
        if (!pointInPolygon(point, outer.points)) {
          throw new Error("A hole is outside the profile boundary.");
        }
      }
      continue;
    }
    const { center, radius } = hole;
    if (!pointInPolygon(center, outer.points)) {
      throw new Error(
        `Hole Ø${(radius * 2).toFixed(1)} at (${center[0].toFixed(1)}, ${center[1].toFixed(1)}) is outside the profile boundary.`,
      );
    }
    let clearance = Infinity;
    for (let i = 0; i < outer.points.length; i++) {
      const a = outer.points[i]!;
      const b = outer.points[(i + 1) % outer.points.length]!;
      clearance = Math.min(clearance, distanceToSegment(center, a, b));
    }
    if (clearance <= radius + 1e-6) {
      throw new Error(
        `Hole Ø${(radius * 2).toFixed(1)} at (${center[0].toFixed(1)}, ${center[1].toFixed(1)}) crosses the profile boundary (clearance ${clearance.toFixed(1)} mm).`,
      );
    }
  }
}

function pointInPolygon(point: readonly [number, number], polygon: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    const intersects =
      a[1] > point[1] !== b[1] > point[1] &&
      point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0];
    if (intersects) inside = !inside;
  }
  return inside;
}

function distanceToSegment(
  point: readonly [number, number],
  a: readonly [number, number],
  b: readonly [number, number],
): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(point[0] - a[0], point[1] - a[1]);
  const t = Math.max(
    0,
    Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSq),
  );
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
}

/**
 * Every loop we build lies in z = 0 by construction, so closedness implies
 * planarity. The `PlanarWire` brand is a type-level only proof.
 */
function asPlanar(wire: ClosedWire): ClosedWire & PlanarWire {
  return wire as ClosedWire & PlanarWire;
}

function counterClockwise(points: readonly (readonly [number, number])[]) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const current = points[i]!;
    const next = points[(i + 1) % points.length]!;
    area += current[0] * next[1] - next[0] * current[1];
  }
  return area < 0 ? [...points].reverse() : [...points];
}
