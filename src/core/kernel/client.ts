import type {
  RenderedBody,
  StepPart,
  ExportFormat,
  FeatureBuildStatus,
  FitResult,
  MeasureResult,
  MeasureTarget,
  KernelFeature,
  KernelRequest,
  KernelResponse,
} from "./protocol";
import type { EdgeRef, TopoRef } from "./protocol";
import type { Vec3 } from "../types";

export interface KernelClientHandlers {
  onReady?: () => void;
  onProgress?: (message: string | null) => void;
  onStepDrawing?: (key: string, path: string | null) => void;
  onMesh?: (
    bodies: RenderedBody[],
    roundTripMs: number,
    features: FeatureBuildStatus[],
  ) => void;
  onError?: (message: string, features?: FeatureBuildStatus[]) => void;
}

/**
 * Main-thread handle for the OCCT worker.
 *
 * Rebuilds are "latest wins": while a build is in flight, newer requests
 * replace each other, and stale results are dropped. That keeps a slider drag
 * from queueing dozens of booleans.
 */
export class KernelClient {
  private worker: Worker;
  private handlers: KernelClientHandlers;
  private ready = false;
  private inFlight = false;
  private pending: KernelFeature[] | null = null;
  private latestGen = 0;
  private sentAt = 0;
  private previewStream: string | null = null;
  private streamStart = 0;
  private boundaryRequests = new Map<
    number,
    {
      resolve: (value: {
        normal: Vec3;
        centroid: Vec3;
        loops: Vec3[][];
        confidence: "exact" | "geometric-fallback";
      }) => void;
      reject: (error: Error) => void;
    }
  >();
  private nextBoundaryId = 1;
  private edgeBoundaryRequests = new Map<
    number,
    {
      resolve: (value: { points: Vec3[]; closed: boolean }) => void;
      reject: (error: Error) => void;
    }
  >();
  private nextEdgeBoundaryId = 1;
  private exportRequests = new Map<
    number,
    {
      resolve: (data: ArrayBuffer) => void;
      reject: (error: Error) => void;
    }
  >();
  private nextExportId = 1;
  private measureRequests = new Map<
    number,
    {
      resolve: (result: MeasureResult) => void;
      reject: (error: Error) => void;
    }
  >();
  private nextMeasureId = 1;
  private inspectionId = 0;
  private inspections = new Map<number, { resolve(parts: StepPart[]): void; reject(error: Error): void }>();

  private edgeSetId = 0;
  private edgeSets = new Map<number, { resolve(edges: EdgeRef[]): void; reject(error: Error): void }>();

  blendEdges(cacheKey: string, seeds: (TopoRef | EdgeRef)[], bodyId?: string): Promise<EdgeRef[]> {
    const requestId = ++this.edgeSetId;
    return new Promise((resolve, reject) => {
      this.edgeSets.set(requestId, { resolve, reject });
      this.post({ type: "blendEdges", cacheKey, seeds, bodyId, requestId });
    });
  }

  private nextFitId = 0;
  private fits = new Map<number, { resolve(result: FitResult): void; reject(error: Error): void }>();

  checkFit(cacheKey: string, targetBodyId: string, importId: string, sectionMeshes = false): Promise<FitResult> {
    const requestId = ++this.nextFitId;
    return new Promise((resolve, reject) => {
      this.fits.set(requestId, { resolve, reject });
      this.post({ type: "checkFit", sectionMeshes, requestId, cacheKey, targetBodyId, importId });
    });
  }

  inspectStep(source: string, forRebuild = false): Promise<StepPart[]> {
    const requestId = ++this.inspectionId;
    return new Promise((resolve, reject) => {
      this.inspections.set(requestId, { resolve, reject });
      this.post({ type: "inspectStep", requestId, source, forRebuild });
    });
  }

  releaseStepInspection() {
    this.post({ type: "releaseStepInspection", requestId: this.inspectionId });
  }

  private rejectQueries(message: string) {
    for (const pending of this.edgeSets.values()) pending.reject(new Error(message));
    this.edgeSets.clear();
    for (const pending of this.inspections.values()) pending.reject(new Error(message));
    this.inspections.clear();
    for (const pending of this.fits.values()) pending.reject(new Error(message));
    this.fits.clear();
  }

  constructor(handlers: KernelClientHandlers = {}) {
    this.handlers = handlers;
    this.worker = new Worker(new URL("../../workers/kernel.worker.ts", import.meta.url), {
      type: "module",
    });
    this.worker.onmessage = (event: MessageEvent<KernelResponse>) => {
      this.receive(event.data);
    };
    this.worker.onerror = (event) => {
      this.handlers.onProgress?.(null);
      this.rejectQueries(event.message || "The geometry worker stopped.");
      this.handlers.onError?.(event.message || "The geometry worker crashed.");
    };
    this.post({ type: "init" });
  }

  /** Rebuild the ordered solid feature list. Latest request wins. */
  rebuild(features: readonly KernelFeature[], previewStream: string | null = null): void {
    this.latestGen += 1;
    this.handlers.onProgress?.(features.some(f => f.kind === "stepImport" && (f.partKeys?.length ?? 0) > 2)
      ? "Building assembly…" : null);
    if (previewStream !== this.previewStream) this.streamStart = this.latestGen;
    this.previewStream = previewStream;
    this.pending = features.length ? [...features] : null;
    this.pump();
  }

  requestStepDrawing(key: string): void {
    this.post({ type: "stepDrawing", key });
  }

  /**
   * Resolve the boundary of a face on a cached prefix solid. Used to keep
   * projected sketch references attached to the body that produced the face,
   * rather than to downstream geometry.
   */
  requestFaceBoundary(
    cacheKey: string,
    ref: TopoRef,
  ): Promise<{
    normal: Vec3;
    centroid: Vec3;
    loops: Vec3[][];
    confidence: "exact" | "geometric-fallback";
  }> {
    const requestId = this.nextBoundaryId++;
    return new Promise((resolve, reject) => {
      this.boundaryRequests.set(requestId, { resolve, reject });
      this.post({ type: "faceBoundary", requestId, cacheKey, ref });
    });
  }

  /**
   * Resolve an edge as a world-space polyline. A picked edge is projected into
   * a sketch as fixed reference lines; circular edges come back closed so the
   * sketch can keep them analytic.
   */
  requestEdgeBoundary(
    cacheKey: string,
    ref: EdgeRef,
  ): Promise<{ points: Vec3[]; closed: boolean }> {
    const requestId = this.nextEdgeBoundaryId++;
    return new Promise((resolve, reject) => {
      this.edgeBoundaryRequests.set(requestId, { resolve, reject });
      this.post({ type: "edgeBoundary", requestId, cacheKey, ref });
    });
  }

  /**
   * Export the cached prefix solid as a file. The caller passes the final
   * feature's cacheKey from the rendered rebuild, so the file always matches
   * the body on screen (not a stale or in-flight mesh).
   */
  exportSolid(format: ExportFormat, cacheKey: string, bodyId?: string): Promise<ArrayBuffer> {
    const requestId = this.nextExportId++;
    return new Promise((resolve, reject) => {
      this.exportRequests.set(requestId, { resolve, reject });
      this.post({
        type: "export",
        bodyId,
        requestId,
        format,
        cacheKey,
      });
    });
  }

  /** Exact measurements of up to two faces/edges on the rendered prefix. */
  measure(
    cacheKey: string,
    targets: readonly MeasureTarget[],
  ): Promise<MeasureResult> {
    const requestId = this.nextMeasureId++;
    return new Promise((resolve, reject) => {
      this.measureRequests.set(requestId, { resolve, reject });
      this.post({
        type: "measure",
        requestId,
        cacheKey,
        targets: [...targets],
      });
    });
  }

  dispose(): void {
    this.rejectQueries("The geometry worker was closed.");
    for (const pending of this.edgeBoundaryRequests.values()) {
      pending.reject(new Error("The geometry worker was disposed."));
    }
    this.edgeBoundaryRequests.clear();
    for (const pending of this.exportRequests.values()) {
      pending.reject(new Error("The geometry worker was disposed."));
    }
    this.exportRequests.clear();
    for (const pending of this.measureRequests.values()) {
      pending.reject(new Error("The geometry worker was disposed."));
    }
    this.measureRequests.clear();
    this.worker.terminate();
  }

  private pump(): void {
    if (!this.ready || this.inFlight || !this.pending) return;
    const features = this.pending;
    this.pending = null;
    this.inFlight = true;
    this.sentAt = performance.now();
    this.post({ type: "rebuild", gen: this.latestGen, features });
  }

  private receive(message: KernelResponse): void {
    switch (message.type) {
      case "stepDrawing":
        this.handlers.onStepDrawing?.(message.key, message.path);
        break;
      case "blendEdges": {
        const pending = this.edgeSets.get(message.requestId);
        this.edgeSets.delete(message.requestId);
        if ("edges" in message) pending?.resolve(message.edges);
        else pending?.reject(new Error(message.error));
        break;
      }
      case "fitChecked": {
        const pending = this.fits.get(message.requestId);
        this.fits.delete(message.requestId);
        if ("result" in message) pending?.resolve(message.result);
        else pending?.reject(new Error(message.error));
        break;
      }
      case "stepInspection": {
        const pending = this.inspections.get(message.requestId);
        this.inspections.delete(message.requestId);
        if (message.parts) pending?.resolve(message.parts);
        else pending?.reject(new Error(message.error ?? "Could not read the STEP file."));
        break;
      }
      case "ready":
        this.ready = true;
        this.handlers.onReady?.();
        this.pump();
        break;
      case "progress":
        if (message.gen === this.latestGen) this.handlers.onProgress?.(message.message);
        break;
      case "result": {
        this.inFlight = false;
        // A continuous drag can outpace OCCT. Present completed frames from
        // this preview while the newest value builds, even before pointer-up.
        if (message.gen === this.latestGen ||
            (this.previewStream !== null && message.gen >= this.streamStart)) {
          if (message.gen === this.latestGen) this.handlers.onProgress?.(null);
          this.handlers.onMesh?.(
            message.bodies,
            performance.now() - this.sentAt,
            message.features,
          );
        }
        this.pump();
        break;
      }
      case "error":
        this.inFlight = false;
        if (message.gen === this.latestGen || message.gen === 0) {
          this.handlers.onProgress?.(null);
          this.handlers.onError?.(message.message, message.features);
        }
        this.pump();
        break;
      case "faceBoundary": {
        const pending = this.boundaryRequests.get(message.requestId);
        if (!pending) break;
        this.boundaryRequests.delete(message.requestId);
        if (message.ok && message.normal && message.centroid && message.loops) {
          pending.resolve({
            normal: message.normal,
            centroid: message.centroid,
            loops: message.loops,
            confidence: message.confidence ?? "exact",
          });
        } else {
          pending.reject(
            new Error(message.message ?? "The face boundary could not be resolved."),
          );
        }
        break;
      }
      case "edgeBoundary": {
        const pending = this.edgeBoundaryRequests.get(message.requestId);
        if (!pending) break;
        this.edgeBoundaryRequests.delete(message.requestId);
        if (message.ok && message.points && message.points.length >= 2) {
          pending.resolve({
            points: message.points,
            closed: message.closed === true,
          });
        } else {
          pending.reject(
            new Error(message.message ?? "The edge boundary could not be resolved."),
          );
        }
        break;
      }
      case "exported": {
        const pending = this.exportRequests.get(message.requestId);
        if (!pending) break;
        this.exportRequests.delete(message.requestId);
        pending.resolve(message.data);
        break;
      }
      case "exportError": {
        const pending = this.exportRequests.get(message.requestId);
        if (!pending) break;
        this.exportRequests.delete(message.requestId);
        pending.reject(new Error(message.message));
        break;
      }
      case "measured": {
        const pending = this.measureRequests.get(message.requestId);
        if (!pending) break;
        this.measureRequests.delete(message.requestId);
        if (message.ok) pending.resolve(message.result);
        else pending.reject(new Error(message.message));
        break;
      }
    }
  }

  private post(message: KernelRequest): void {
    this.worker.postMessage(message);
  }
}
