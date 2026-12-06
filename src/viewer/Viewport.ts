import type { FitSectionMesh } from "../core/kernel/protocol";
import { clipPolygon, sectionGeometry } from "./section";
import { bodyCreatorId } from "../core/doc/bodies";
import type { BodyAppearance } from "../core/doc/types";
import * as THREE from "three";
import { defaultGuides, makeGuides, orbitRotation, worldZ, type CubeFace, type OrbitMode, type Projection, type ViewGuides } from "./navigation";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import type { BodyDiff, BodyMesh } from "../core/kernel/protocol";
import {
  edgeFaceKey,
  edgeRefKey,
  faceRefKey,
  type EdgeGroup,
  type EdgeRef,
} from "../core/kernel/protocol";
import type { PlaneFrame, Vec3 } from "../core/types";
import type { OffsetHint } from "./offsetHint";
import {
  boxBetween,
  boxIsEmpty,
  pointInBox,
  polygonIsEmpty,
  polylineInBox,
  polylineTouchesPolygon,
  type ScreenPoint,
} from "./marquee";
import {
  edgeGroupForVertex,
  edgePick,
  edgePositionsForGroup,
  datumPick,
  edgeUnitForMesh,
  faceGroupForTriangle,
  facePick,
  type BodyPick,
  type EdgeUnit,
} from "./picking";

/**
 * Imperative three.js scene. Deliberately not react-three-fiber: picking and
 * sketch dragging are hot paths that should not go through React's render loop.
 *
 * Model space is Z-up (CAD convention), matching OCCT.
 */
type ViewportTheme = "day" | "night";

/** What the model cursor may pick. Bodies wait for the multi-body work. */
export type ModelPickFilter = "all" | "edges" | "faces" | "profiles";

/** The overlapping picks under the cursor, for the Select Other chip. */
export interface PickInfo {
  candidates: readonly BodyPick[];
  index: number;
  /** Cursor position relative to the canvas, in CSS pixels. */
  x: number;
  y: number;
  /** The cursor hit something, but the active filter excluded it. */
  blocked: boolean;
}

export interface ViewportOptions {
  theme?: ViewportTheme;
  /** Highlighter colour for hover/selection overlays. */
  highlightColor?: string;
  /**
   * Ephemeral body selection callback; null means cleared. `additive` is the
   * Shift modifier at pick time (used for multi-edge selection). `info`
   * carries every overlapping candidate for Select Other.
   */
  onPick?: (
    pick: BodyPick | null,
    additive: boolean,
    info?: PickInfo,
  ) => void;
  /**
   * Edges enclosed (box) or touched (lasso) by a marquee gesture. An empty
   * list means the gesture selected nothing and must not change the selection.
   */
  onMarquee?: (picks: readonly BodyPick[], additive: boolean) => void;
  /**
   * A click while the draft profile pick is armed: the pointer projected onto
   * the sketch plane in local sketch coordinates, or null when the ray is
   * parallel to it. The ordinary body pick is not delivered in this mode.
   */
  onProfilePick?: (
    point: readonly [number, number] | null,
    additive: boolean,
  ) => void;
  /** The sketch-plane point under the cursor while the profile pick is armed. */
  onProfileHover?: (point: readonly [number, number] | null) => void;
  /**
   * A box/lasso gesture while the profile pick is armed, already projected to
   * local sketch coordinates. An empty polygon is not delivered.
   */
  onProfileMarquee?: (
    points: ReadonlyArray<readonly [number, number]>,
    additive: boolean,
    tool: "box" | "lasso",
  ) => void;
  /** The on-geometry height arrow is being dragged. */
  onExtrudeHandleHeight?: (height: number, reverse: boolean) => void;
  onExtrudeHandleEnd?: () => void;
  /** The angle-arc knob is being dragged. */
  onAngleHandleAngle?: (angle: number) => void;
  onAngleHandleEnd?: () => void;
}

/** A sketch rendered on its plane in the model view. Plain data, no three.js. */
export interface SketchOverlayData {
  /** Resting sketch in the model workspace. */
  sketchId?: string;
  /** Local sketch plane -> world. Omitted for the default XY plane. */
  frame?: PlaneFrame;
  curves: ReadonlyArray<{
    points: ReadonlyArray<readonly [number, number]>;
    construction?: boolean;
    /** A fixed X/Y reference axis: quiet and never a profile edge. */
    reference?: boolean;
    /** An axis-pick candidate: a sketch line or an X/Y reference. */
    candidate?: boolean;
    /** The axis candidate under the cursor. */
    hover?: boolean;
  }>;
  points: ReadonlyArray<{
    position: readonly [number, number];
    construction?: boolean;
  }>;
  /** Filled profile loops used by the active extrude, with holes. */
  fills?: ReadonlyArray<{
    regionId?: string;
    outer: ReadonlyArray<readonly [number, number]>;
    holes?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
    /** A selected draft profile, versus the quiet all-region pick wash. */
    selected?: boolean;
    /** The region under the cursor while picking. */
    hover?: boolean;
    /** Void profiles stay fainter until selected. */
    kind?: "material" | "void";
  }>;
  /** Draw the faint plane quad that marks the draft's sketch plane. */
  planeQuad?: boolean;
  /** The chosen revolve axis, drawn as an infinite highlighter+ink line. */
  axis?: {
    at: readonly [number, number];
    direction: readonly [number, number];
  };
  /** A partial revolve's end profile and angle arc, in world coordinates. */
  revolveEnd?: {
    loops: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>;
    arc: ReadonlyArray<readonly [number, number, number]>;
    handle: AngleHandle;
  };
}

export type { BodyPick };

/** The draggable distance arrow for a blind, one-sided extrude. */
export interface ExtrudeHandle {
  reverseHeight?: number;
  origin: Vec3;
  direction: Vec3;
  height: number;
}

/** The draggable knob at the end of a partial revolve's angle arc. */
export interface AngleHandle {
  center: Vec3;
  axis: Vec3;
  radius: number;
  startDirection: Vec3;
  angle: number;
  direction: "ccw" | "cw";
}

/** The model selection gesture: click, window box, or freehand lasso. */
export type ModelPickTool = "select" | "box" | "lasso";

export interface DatumPlaneOverlay {
  featureId: string;
  frame: PlaneFrame;
}

export class Viewport {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private readonly fieldOfView = 42;
  private readonly guidesGroup = new THREE.Group();
  private guides = defaultGuides;
  private orbitMode: OrbitMode = "upright";
  private orbitDrag: { id: number; x: number; y: number; moved: boolean } | null = null;
  private transition: { from: THREE.Quaternion; to: THREE.Quaternion; start: number } | null = null;
  /** Screen-space sketch point controls follow camera motion, zoom and resize. */
  private projectedControls?: () => void;

  listenToProjection(update?: () => void) {
    this.projectedControls = update;
    update?.();
  }

  projectToCanvas(position: Vec3, rect: DOMRect) {
    return this.projectPoint(new THREE.Vector3(...position), rect);
  }

  private cameraListener?: (orientation: THREE.Quaternion) => void;
  private publishedOrientation = new THREE.Quaternion();
  private controls: OrbitControls;
  private body = new THREE.Group();
  private sectionPlane: THREE.Plane | null = null;
  private sectionOverlaps: readonly { bodyId: string; mesh: FitSectionMesh }[] = [];
  private sectionCaps = new THREE.Group();
  private sketch = new THREE.Group();
  private datumPoints = new THREE.Group();
  private datumAxes = new THREE.Group();
  private datums = new THREE.Group();
  private datumPlanes: ReadonlyArray<DatumPlaneOverlay> = [];
  private readonly datumByFeature = new Map<string, DatumPlaneOverlay>();
  private supportPreviewGroup = new THREE.Group();
  private supportPreviewFrame: PlaneFrame | null = null;
  private dimmed = false;
  private visibleSketches: readonly SketchOverlayData[] = [];
  private profileMeshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private modelProfilesPickable = false;
  private sketchOverlay: SketchOverlayData | null = null;
  private readonly sketchLineMaterials = new Set<LineMaterial>();
  /** Screen-space hover/selection edge materials, rebuilt with the pick. */
  private readonly overlayLineMaterials = new Set<LineMaterial>();
  private environment = new THREE.Group();
  private hoverGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();
  private edgeSelectionGroup = new THREE.Group();
  private faceSelectionGroup = new THREE.Group();
  /** The faces one history feature introduced, highlighted on its step. */
  private featureGroup = new THREE.Group();
  private featureHighlightId: string | null = null;
  /** The pre-offset body shown as a ghost under an offset draft. */
  private ghostGroup = new THREE.Group();
  private ghostMesh: BodyMesh | null = null;
  /** Source-face boundary and normal arrows for an offset draft. */
  private offsetHintGroup = new THREE.Group();
  private offsetHint: OffsetHint | null = null;
  /** Added/removed material for an offset preview. */
  private diffGroup = new THREE.Group();
  private diff: BodyDiff | null = null;
  private theme: ViewportTheme;
  private highlightColor: string;
  private readonly onPick?: (
    pick: BodyPick | null,
    additive: boolean,
    info?: PickInfo,
  ) => void;
  private readonly onProfilePick?: (
    point: readonly [number, number] | null,
    additive: boolean,
  ) => void;
  private readonly onProfileHover?: (
    point: readonly [number, number] | null,
  ) => void;
  private readonly onProfileMarquee?: (
    points: ReadonlyArray<readonly [number, number]>,
    additive: boolean,
    tool: "box" | "lasso",
  ) => void;
  private readonly onExtrudeHandleHeight?: (height: number, reverse: boolean) => void;
  private readonly onExtrudeHandleEnd?: () => void;
  private extrudeHandle: ExtrudeHandle | null = null;
  private readonly extrudeHandleGroup = new THREE.Group();
  private extrudeHandleDrag: { pointerId: number; reverse: boolean } | null = null;
  private readonly onAngleHandleAngle?: (angle: number) => void;
  private readonly onAngleHandleEnd?: () => void;
  private angleHandle: AngleHandle | null = null;
  private readonly angleHandleGroup = new THREE.Group();
  private angleHandleDrag: { pointerId: number } | null = null;
  /** undefined = off; null = the default XY plane. */
  private profilePickFrame: PlaneFrame | null | undefined = undefined;
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private framed = false;
  private active = true;
  private dirty = true;
  private readonly canvas: HTMLCanvasElement;

  private mesh: BodyMesh | null = null;
  private previewToolId?: string;
  private bodyAppearances: ReadonlyMap<string, BodyAppearance> = new Map();
  private highlightedBody: string | null = null;
  private solid: THREE.Mesh | null = null;
  private edges: THREE.LineSegments | null = null;
  private showBodyEdges = true;
  private edgeUnit: EdgeUnit = "segment";
  private readonly raycaster = new THREE.Raycaster();
  private pointerStart: { x: number; y: number; pointerId: number } | null = null;
  private hoverPick: BodyPick | null = null;
  private selectedPick: BodyPick | null = null;
  private edgePicks: BodyPick[] = [];
  private facePicks: BodyPick[] = [];
  private pickFilter: ModelPickFilter | "support" = "all";
  private pickTool: ModelPickTool = "select";
  private marquee: {
    tool: "box" | "lasso";
    additive: boolean;
    pointerId: number;
    points: ScreenPoint[];
  } | null = null;
  private marqueeEl: HTMLDivElement | null = null;
  private readonly onMarquee?: (picks: readonly BodyPick[], additive: boolean) => void;
  private pickCandidates: BodyPick[] = [];
  private pickCandidateIndex = 0;
  private pickCursor = { x: 0, y: 0 };
  /** Swallow the pick for the current click (a background click dismisses an
   * operation instead of selecting through it). */
  private suppressClick = false;

  constructor(canvas: HTMLCanvasElement, options: ViewportOptions = {}) {
    this.canvas = canvas;
    this.theme = options.theme ?? "night";
    this.highlightColor = options.highlightColor ?? "#ddff00";
    this.canvas.dataset.highlightColor = this.highlightColor;
    this.onPick = options.onPick;
    this.onMarquee = options.onMarquee;
    this.onProfilePick = options.onProfilePick;
    this.onProfileHover = options.onProfileHover;
    this.onProfileMarquee = options.onProfileMarquee;
    this.onExtrudeHandleHeight = options.onExtrudeHandleHeight;
    this.onExtrudeHandleEnd = options.onExtrudeHandleEnd;
    this.onAngleHandleAngle = options.onAngleHandleAngle;
    this.onAngleHandleEnd = options.onAngleHandleEnd;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      stencil: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.background());

    this.camera = new THREE.PerspectiveCamera(this.fieldOfView, 1, 0.1, 10_000);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(110, -150, 95);
    this.canvas.dataset.cameraFov = String(this.camera.fov);
    this.canvas.dataset.bodyVisible = "true";
    this.canvas.dataset.cameraUp = "0,0,1";
    this.canvas.dataset.extrudeHandle = "off";
    this.canvas.dataset.extrudeHandleHeight = "";
    this.canvas.dataset.extrudeHandleTip = "";
    this.canvas.dataset.extrudeHandleBase = "";
    this.canvas.dataset.angleHandle = "off";
    this.canvas.dataset.angleHandleTip = "";
    this.canvas.dataset.angleHandleStart = "";
    this.canvas.dataset.angleHandleOpposite = "";

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.addEventListener("change", this.onCameraChange);
    this.controls.enableRotate = false; // Rotation is shared by the cube and canvas.
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.rotateSpeed = 0.8;
    this.controls.zoomSpeed = 1.5;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 2000;
    this.controls.target.set(30, 20, 0);
    this.controls.update();

    this.scene.add(this.body, this.sectionCaps);
    this.scene.add(this.sketch);
    this.scene.add(this.datums, this.datumAxes, this.datumPoints);
    this.scene.add(this.supportPreviewGroup);
    this.scene.add(this.environment, this.guidesGroup);
    this.scene.add(this.hoverGroup);
    this.scene.add(this.selectionGroup);
    this.scene.add(this.edgeSelectionGroup);
    this.scene.add(this.faceSelectionGroup);
    this.scene.add(this.featureGroup);
    this.scene.add(this.ghostGroup);
    this.scene.add(this.offsetHintGroup);
    this.scene.add(this.diffGroup);
    this.scene.add(this.extrudeHandleGroup);
    this.scene.add(this.angleHandleGroup);
    this.addEnvironment();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();

    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerCancel);
    canvas.addEventListener("pointerleave", this.onPointerLeave);

    this.startLoop();
  }

  setTheme(theme: ViewportTheme): void {
    if (this.theme === theme || this.disposed) return;
    this.theme = theme;
    this.scene.background = new THREE.Color(this.background());
    this.rebuildSection();
    this.addEnvironment();
    this.setGuides(this.guides);
    this.applyBodyTheme();
    this.rebuildSketchOverlay();
    this.setDatumPlanes(this.datumPlanes);
    this.setSupportPreview(this.supportPreviewFrame);
    // Cut red and ghost ink are theme tokens, and the highlighter may be the
    // same value in both modes; re-materialise the diff even when the colour
    // effect below does not run.
    this.setDiff(this.diff);
    this.setOffsetHint(this.offsetHint);
    this.setExtrudeHandle(this.extrudeHandle);
    this.dirty = true;
  }

  setHighlightColor(color: string): void {
    if (this.highlightColor === color || this.disposed) return;
    this.highlightColor = color;
    this.canvas.dataset.highlightColor = color;
    // Every highlighter-coloured overlay is reconstructed from the new colour.
    // A face pick or a step's generated-face wash would otherwise keep the old
    // material until the selection or mesh changed.
    this.rebuildFeatureHighlight();
    this.rebuildSelectionOverlays();
    this.rebuildSketchOverlay();
    this.setSupportPreview(this.supportPreviewFrame);
    this.setDiff(this.diff);
    this.setOffsetHint(this.offsetHint);
    this.dirty = true;
  }

  setBodyEdgesVisible(visible: boolean): void {
    this.showBodyEdges = visible;
    if (this.edges) this.edges.visible = visible;
    this.dirty = true;
  }

  setBodyVisible(visible: boolean): void {
    this.canvas.dataset.bodyVisible = String(visible);
    if (!visible) this.canvas.dataset.visibleBodies = "[]";
    for (const layer of [this.body, this.sectionCaps, this.featureGroup, this.edgeSelectionGroup, this.faceSelectionGroup,
      this.ghostGroup, this.offsetHintGroup, this.diffGroup]) layer.visible = visible;
    if (!visible) {
      this.setHover(null);
      this.clearPick();
    }
    this.dirty = true;
  }

  setVisibleSketches(sketches: readonly SketchOverlayData[], pickable: boolean): void {
    this.visibleSketches = sketches;
    this.modelProfilesPickable = pickable;
    this.canvas.dataset.visibleSketches = sketches.map(sketch => sketch.sketchId).join(" ");
    this.rebuildSketchOverlay();
    this.dirty = true;
  }

  /**
   * Show the active extrude's source sketch on its plane. Lines are drawn over
   * the body (depthTest false), like Fusion's sketch preview, so the sketch
   * plane and the one-sided/symmetric direction are readable.
   */
  setSketchOverlay(overlay: SketchOverlayData | null): void {
    if (this.disposed) return;
    this.sketchOverlay = overlay;
    this.canvas.dataset.sketchOverlay = overlay ? "on" : "off";
    this.canvas.dataset.sketchCurves = String(overlay?.curves.length ?? 0);
    this.canvas.dataset.sketchReferenceCurves = String(
      overlay?.curves.filter((curve) => curve.reference).length ?? 0,
    );
    this.canvas.dataset.sketchAxisCandidates = String(
      overlay?.curves.filter((curve) => curve.candidate).length ?? 0,
    );
    this.canvas.dataset.draftAxis = overlay?.axis ? "on" : "off";
    this.canvas.dataset.revolveEnd = overlay?.revolveEnd ? "on" : "off";
    this.canvas.dataset.draftPlane = overlay?.planeQuad ? "on" : "off";
    this.canvas.dataset.sketchFrame = overlay?.frame
      ? JSON.stringify(overlay.frame)
      : "identity";
    this.canvas.dataset.sketchFills = String(overlay?.fills?.length ?? 0);
    // The drawing sits on its plane in world depth, so the body occludes it.
    this.canvas.dataset.sketchDepth = overlay ? "depth" : "";
    this.rebuildSketchOverlay();
    // If the overlay landed after the first preview (the worker can answer
    // before the effect that sets it), frame once the plane is known.
    if (!this.framed && this.mesh) {
      this.frameDraft(overlay?.frame ?? null);
      this.framed = true;
    }
    this.dirty = true;
  }

  setDatumPoints(positions: readonly Vec3[]): void {
    this.clearGroup(this.datumPoints);
    if (positions.length) {
      const geometry = new THREE.BufferGeometry().setFromPoints(positions.map(p => new THREE.Vector3(...p)));
      const material = new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, depthTest: false, depthWrite: false,
        color: this.theme === "day" ? 0x536e80 : 0xb6cfdd });
      const marks = new THREE.Points(geometry, material);
      marks.renderOrder = 5;
      this.datumPoints.add(marks);
    }
    this.canvas.dataset.datumPoints = JSON.stringify(positions);
    this.dirty = true;
  }

  setDatumAxes(axes: ReadonlyArray<readonly [Vec3, Vec3]>): void {
    this.clearGroup(this.datumAxes);
    for (const [a, b] of axes) {
      const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
      const length = start.distanceTo(end);
      const extension = end.clone().sub(start).normalize().multiplyScalar(Math.max(5, length * 0.3));
      const geometry = new THREE.BufferGeometry().setFromPoints([start.sub(extension), end.add(extension)]);
      const material = new THREE.LineDashedMaterial({ color: this.theme === "day" ? 0x536e80 : 0xb6cfdd,
        dashSize: Math.max(1, length / 10), gapSize: Math.max(0.5, length / 30), depthTest: false, depthWrite: false });
      const line = new THREE.Line(geometry, material);
      line.computeLineDistances();
      line.renderOrder = 4;
      this.datumAxes.add(line);
    }
    this.canvas.dataset.datumAxes = JSON.stringify(axes);
    this.dirty = true;
  }

  /** Show datum planes as faint translucent quads with their local axes. */
  setDatumPlanes(planes: ReadonlyArray<DatumPlaneOverlay>): void {
    if (this.disposed) return;
    this.datumPlanes = planes;
    this.datumByFeature.clear();
    this.canvas.dataset.datumPlanes = String(planes.length);
    this.clearGroup(this.datums);
    const day = this.theme === "day";
    const fill = new THREE.MeshBasicMaterial({
      color: day ? 0x8c9aa6 : 0x8f9ca8,
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const line = new THREE.LineBasicMaterial({
      color: day ? 0x6d7b88 : 0x9aa7b3,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const size = 80;
    for (const { featureId, frame } of planes) {
      this.datumByFeature.set(featureId, { featureId, frame });
      const matrix = new THREE.Matrix4()
        .makeBasis(
          new THREE.Vector3(...frame.xAxis),
          new THREE.Vector3(...frame.yAxis),
          new THREE.Vector3(...frame.normal),
        )
        .setPosition(new THREE.Vector3(...frame.origin));
      const plane = new THREE.PlaneGeometry(size, size);
      // Build the outline from the local plane, then transform both once. Edges
      // built from an already-transformed geometry would be transformed twice.
      const border = new THREE.EdgesGeometry(plane);
      plane.applyMatrix4(matrix);
      border.applyMatrix4(matrix);
      const mesh = new THREE.Mesh(plane, fill.clone());
      mesh.userData.datumId = featureId;
      mesh.renderOrder = 1;
      const outline = new THREE.LineSegments(border, line.clone());
      outline.renderOrder = 2;
      outline.raycast = () => {};
      this.datums.add(mesh);
      this.datums.add(outline);

      const axisGeometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-size / 2, 0, 0).applyMatrix4(matrix),
        new THREE.Vector3(size / 2, 0, 0).applyMatrix4(matrix),
        new THREE.Vector3(0, -size / 2, 0).applyMatrix4(matrix),
        new THREE.Vector3(0, size / 2, 0).applyMatrix4(matrix),
      ]);
      const axes = new THREE.LineSegments(axisGeometry, line.clone());
      axes.renderOrder = 2;
      axes.raycast = () => {};
      this.datums.add(axes);
    }
    fill.dispose();
    line.dispose();
    this.rebuildSelectionOverlays();
    this.dirty = true;
  }

  /** Dim the body while a support choice is being previewed. */
  setDimmed(dimmed: boolean): void {
    if (this.dimmed === dimmed) return;
    this.dimmed = dimmed;
    this.canvas.dataset.bodyDimmed = dimmed ? "on" : "off";
    this.applyBodyTheme();
    this.dirty = true;
  }

  /** The draggable height arrow for a blind, one-sided extrude. */
  setExtrudeHandle(handle: ExtrudeHandle | null): void {
    if (this.disposed) return;
    this.extrudeHandle = handle;
    this.canvas.dataset.extrudeHandle = handle ? "on" : "off";
    this.canvas.dataset.extrudeHandleHeight = handle
      ? handle.height.toFixed(3)
      : "";
    if (!handle) {
      this.canvas.dataset.extrudeHandleReverseTip = "";
      this.canvas.dataset.extrudeHandleTip = "";
      this.canvas.dataset.extrudeHandleBase = "";
    }
    this.clearGroup(this.extrudeHandleGroup);
    this.clearGroup(this.angleHandleGroup);
    if (!handle) {
      this.dirty = true;
      return;
    }
    this.drawExtrudeHandle(handle, handle.height, false);
    if (handle.reverseHeight !== undefined) this.drawExtrudeHandle(handle, handle.reverseHeight, true);
    this.updateExtrudeHandleTip();
    this.dirty = true;
  }

  private drawExtrudeHandle(handle: ExtrudeHandle, distance: number, reverse: boolean): void {
    const direction = new THREE.Vector3(...handle.direction).normalize();
    const origin = new THREE.Vector3(...handle.origin);
    const height = Math.max(0.1, distance);
    if (reverse) direction.negate();
    const tip = origin.clone().addScaledVector(direction, height);
    const material = new THREE.MeshBasicMaterial({
      color: this.highlightColor,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
    });
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, height, 10),
      material,
    );
    shaft.position.copy(origin).addScaledVector(direction, height / 2);
    shaft.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction,
    );
    shaft.renderOrder = 10;
    shaft.raycast = () => {};
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 16, 12),
      material,
    );
    knob.position.copy(tip);
    knob.renderOrder = 11;
    knob.raycast = () => {};
    this.extrudeHandleGroup.add(shaft, knob);
    if (reverse) return;
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 12, 8),
      material,
    );
    base.position.copy(origin);
    base.renderOrder = 10;
    base.raycast = () => {};
    this.extrudeHandleGroup.add(base);
  }

  /** The draggable knob at the end of a partial revolve's angle arc. */
  setAngleHandle(handle: AngleHandle | null): void {
    if (this.disposed) return;
    this.angleHandle = handle;
    this.canvas.dataset.angleHandle = handle ? "on" : "off";
    this.clearGroup(this.angleHandleGroup);
    if (!handle) {
      this.canvas.dataset.angleHandleTip = "";
      this.canvas.dataset.angleHandleStart = "";
      this.canvas.dataset.angleHandleOpposite = "";
      this.dirty = true;
      return;
    }
    const axis = new THREE.Vector3(...handle.axis).normalize();
    const start = new THREE.Vector3(...handle.startDirection).normalize();
    const sweep =
      (handle.angle * Math.PI) / 180 * (handle.direction === "cw" ? -1 : 1);
    const endDirection = start
      .clone()
      .applyAxisAngle(axis, sweep)
      .normalize();
    const end = new THREE.Vector3(...handle.center).addScaledVector(
      endDirection,
      handle.radius,
    );
    const material = new THREE.MeshBasicMaterial({
      color: this.highlightColor,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      depthWrite: false,
    });
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 16, 12),
      material,
    );
    knob.position.copy(end);
    knob.renderOrder = 11;
    knob.raycast = () => {};
    this.angleHandleGroup.add(knob);
    this.updateAngleHandlePoints();
    this.dirty = true;
  }

  private updateAngleHandlePoints(): void {
    if (!this.angleHandle) return;
    const handle = this.angleHandle;
    const axis = new THREE.Vector3(...handle.axis).normalize();
    const start = new THREE.Vector3(...handle.startDirection).normalize();
    const center = new THREE.Vector3(...handle.center);
    const startPoint = center.clone().addScaledVector(start, handle.radius);
    const opposite = center.clone().addScaledVector(start, -handle.radius);
    const sweep =
      (handle.angle * Math.PI) / 180 * (handle.direction === "cw" ? -1 : 1);
    const endDirection = start.clone().applyAxisAngle(axis, sweep).normalize();
    const end = center.clone().addScaledVector(endDirection, handle.radius);
    const tip = this.worldToClient(end);
    const startScreen = this.worldToClient(startPoint);
    const oppositeScreen = this.worldToClient(opposite);
    this.canvas.dataset.angleHandleTip = tip
      ? `${tip.x.toFixed(1)},${tip.y.toFixed(1)}`
      : "";
    this.canvas.dataset.angleHandleStart = startScreen
      ? `${startScreen.x.toFixed(1)},${startScreen.y.toFixed(1)}`
      : "";
    this.canvas.dataset.angleHandleOpposite = oppositeScreen
      ? `${oppositeScreen.x.toFixed(1)},${oppositeScreen.y.toFixed(1)}`
      : "";
  }

  private hitAngleHandle(event: PointerEvent): boolean {
    const raw = this.canvas.dataset.angleHandleTip;
    if (!raw) return false;
    const [x, y] = raw.split(",").map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    return Math.hypot(event.clientX - x!, event.clientY - y!) <= 20;
  }

  private angleHandleAngleAt(event: PointerEvent): number | null {
    if (!this.angleHandle) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(ndc, this.camera);
    const axis = new THREE.Vector3(...this.angleHandle.axis).normalize();
    const center = new THREE.Vector3(...this.angleHandle.center);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      axis,
      center,
    );
    const hit = this.raycaster.ray.intersectPlane(
      plane,
      new THREE.Vector3(),
    );
    if (!hit) return null;
    const v = hit.sub(center);
    v.addScaledVector(axis, -v.dot(axis)).normalize();
    const start = new THREE.Vector3(
      ...this.angleHandle.startDirection,
    ).normalize();
    const raw = Math.atan2(
      new THREE.Vector3().crossVectors(start, v).dot(axis),
      start.dot(v),
    );
    const traveled =
      this.angleHandle.direction === "ccw"
        ? raw < 0
          ? raw + Math.PI * 2
          : raw
        : raw > 0
          ? Math.PI * 2 - raw
          : -raw;
    return Math.max(1, Math.min(360, (traveled * 180) / Math.PI));
  }

  private extrudeHandleTip(reverse = false): THREE.Vector3 | null {
    if (!this.extrudeHandle || (reverse && this.extrudeHandle.reverseHeight === undefined)) return null;
    return new THREE.Vector3(...this.extrudeHandle.origin).addScaledVector(
      new THREE.Vector3(...this.extrudeHandle.direction).normalize(),
      reverse ? -this.extrudeHandle.reverseHeight! : this.extrudeHandle.height,
    );
  }

  private worldToClient(point: THREE.Vector3): ScreenPoint | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.camera.updateMatrixWorld();
    const ndc = point.clone().project(this.camera);
    return {
      x: rect.left + ((ndc.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - ndc.y) / 2) * rect.height,
    };
  }

  private updateExtrudeHandleTip(): void {
    const tip = this.extrudeHandleTip();
    if (!tip) {
      this.canvas.dataset.extrudeHandleReverseTip = "";
      this.canvas.dataset.extrudeHandleTip = "";
      this.canvas.dataset.extrudeHandleBase = "";
      return;
    }
    const back = this.extrudeHandleTip(true);
    const reverse = back && this.worldToClient(back);
    this.canvas.dataset.extrudeHandleReverseTip = reverse ? `${reverse.x.toFixed(1)},${reverse.y.toFixed(1)}` : "";
    const screen = this.worldToClient(tip);
    this.canvas.dataset.extrudeHandleTip = screen
      ? `${screen.x.toFixed(1)},${screen.y.toFixed(1)}`
      : "";
    const base = this.extrudeHandle
      ? this.worldToClient(
          new THREE.Vector3(...this.extrudeHandle.origin),
        )
      : null;
    this.canvas.dataset.extrudeHandleBase = base
      ? `${base.x.toFixed(1)},${base.y.toFixed(1)}`
      : "";
  }

  private hitExtrudeHandle(event: PointerEvent): "forward" | "reverse" | null {
    const distance = (reverse: boolean) => {
      const tip = this.extrudeHandleTip(reverse);
      const screen = tip && this.worldToClient(tip);
      return screen ? Math.hypot(event.clientX - screen.x, event.clientY - screen.y) : Infinity;
    };
    const forward = distance(false), reverse = distance(true);
    if (Math.min(forward, reverse) > 20) return null;
    return reverse < forward ? "reverse" : "forward";
  }

  private extrudeHandleHeightAt(event: PointerEvent): number | null {
    if (!this.extrudeHandle) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(ndc, this.camera);
    const ray = this.raycaster.ray;
    const origin = new THREE.Vector3(...this.extrudeHandle.origin);
    const direction = new THREE.Vector3(
      ...this.extrudeHandle.direction,
    ).normalize();
    if (this.extrudeHandleDrag?.reverse) direction.negate();
    const w = ray.origin.clone().sub(origin);
    const b = ray.direction.dot(direction);
    const d = ray.direction.dot(w);
    const e = direction.dot(w);
    const denominator = 1 - b * b;
    if (Math.abs(denominator) < 1e-6) return null;
    const t = (b * e - d) / denominator;
    const along = e + t * b;
    return Math.max(0.1, Math.min(1000, along));
  }

  /** Preview the plane a new sketch will use, without touching datum planes. */
  setSupportPreview(frame: PlaneFrame | null): void {
    if (this.disposed) return;
    this.supportPreviewFrame = frame;
    this.canvas.dataset.supportPreview = frame ? "on" : "off";
    this.canvas.dataset.supportPreviewOrigin = frame
      ? frame.origin.map((value) => value.toFixed(3)).join(",")
      : "";
    this.clearGroup(this.supportPreviewGroup);
    if (!frame) {
      this.dirty = true;
      return;
    }
    const matrix = new THREE.Matrix4()
      .makeBasis(
        new THREE.Vector3(...frame.xAxis),
        new THREE.Vector3(...frame.yAxis),
        new THREE.Vector3(...frame.normal),
      )
      .setPosition(new THREE.Vector3(...frame.origin));
    const size = 84;
    const plane = new THREE.PlaneGeometry(size, size);
    const border = new THREE.EdgesGeometry(plane);
    plane.applyMatrix4(matrix);
    border.applyMatrix4(matrix);
    const fill = new THREE.Mesh(
      plane,
      new THREE.MeshBasicMaterial({
        color: this.highlightColor,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    fill.renderOrder = 3;
    fill.raycast = () => {};
    const outline = new THREE.LineSegments(
      border,
      new THREE.LineBasicMaterial({
        color: this.highlightColor,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    outline.renderOrder = 4;
    outline.raycast = () => {};
    this.supportPreviewGroup.add(fill);
    this.supportPreviewGroup.add(outline);
    this.dirty = true;
  }

  /** Pause rendering while the 3D view is hidden (sketch mode). */
  setActive(active: boolean): void {
    if (this.active === active || this.disposed) return;
    this.active = active;
    if (active) {
      this.dirty = true;
      this.startLoop();
    } else {
      this.setHover(null);
      this.renderer.setAnimationLoop(null);
    }
  }

  setSection(origin: Vec3 | null, normal?: Vec3, offset = 0, flip = false, overlaps: typeof this.sectionOverlaps = []): void {
    if (this.disposed) return;
    this.sectionOverlaps = overlaps;
    this.sectionPlane = null;
    if (origin && normal) {
      const n = new THREE.Vector3(...normal).normalize();
      const p = new THREE.Vector3(...origin).addScaledVector(n, offset);
      this.sectionPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(flip ? n : n.negate(), p);
    }
    this.renderer.clippingPlanes = this.sectionPlane ? [this.sectionPlane] : [];
    this.setHover(null);
    this.rebuildSection();
    this.dirty = true;
  }

  private rebuildSection(): void {
    this.clearGroup(this.sectionCaps);
    this.canvas.dataset.sectionBodies = "[]";
    this.canvas.dataset.sectionInterference = "[]";
    if (!this.mesh || !this.sectionPlane) return;
    const sections = sectionGeometry(this.mesh, this.sectionPlane);
    const geometry = (vertices: number[]) => new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    for (const { id, lines, fill } of sections) {
      const cap = new THREE.Mesh(geometry(fill), new THREE.MeshBasicMaterial({
        color: this.bodyAppearances.get(id)?.color ?? this.bodyColor(), side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
      }));
      const hatch = new THREE.LineSegments(geometry(lines), new THREE.LineBasicMaterial({ color: this.edgeColor() }));
      hatch.raycast = () => {};
      this.sectionCaps.add(cap, hatch);
    }
    const intersections: string[] = [];
    for (const { bodyId, mesh } of this.sectionOverlaps) {
      const section = sectionGeometry(mesh, this.sectionPlane)[0];
      if (!section) continue;
      const mark = new THREE.Mesh(geometry(section.fill), new THREE.MeshBasicMaterial({
        color: this.cutColor(), side: THREE.DoubleSide, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }));
      mark.raycast = () => {};
      mark.renderOrder = 3;
      this.sectionCaps.add(mark);
      intersections.push(bodyId);
    }
    this.canvas.dataset.sectionInterference = JSON.stringify(intersections);
    this.canvas.dataset.sectionBodies = JSON.stringify(sections.map(s => s.id));
  }

  setMesh(mesh: BodyMesh): void {
    this.clearBody();
    this.mesh = mesh;
    this.canvas.dataset.visibleBodies = JSON.stringify(mesh.bodyRanges?.map(body => body.id) ?? []);
    this.edgeUnit = edgeUnitForMesh(mesh);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(mesh.normals, 3));
    geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const makeMaterial = () => new THREE.MeshStandardMaterial({
      color: this.bodyColor(),
      metalness: 0,
      roughness: 0.94,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const material = mesh.bodyRanges?.map((range, i) => {
      geometry.addGroup(range.start, range.count, i);
      return makeMaterial();
    }) ?? makeMaterial();
    const solid = new THREE.Mesh(geometry, material);
    solid.name = "body";
    this.body.add(solid);
    this.solid = solid;

    const edgeGeometry = new THREE.BufferGeometry();
    edgeGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(mesh.edgePositions, 3),
    );
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: this.edgeColor(),
      transparent: true,
      opacity: 0.9,
    });
    const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
    edges.name = "edges";
    edges.visible = this.showBodyEdges;
    this.body.add(edges);
    this.edges = edges;
    this.applyBodyTheme();

    this.rebuildFeatureHighlight();
    this.rebuildEdgeSelection();
    this.rebuildFaceSelection();
    if (!this.framed && geometry.boundingSphere) {
      this.frameDraft(this.sketchOverlay?.frame ?? null);
      this.framed = true;
    }
    // A rebuild can remove a face/edge. Drop a selection only when its stable
    // ref is gone; an edit that merely re-hashes keeps the selection.
    if (this.selectedPick && !this.pickExists(this.selectedPick)) {
      this.selectedPick = null;
      this.onPick?.(null, false);
    }
    this.setDiff(mesh.diff ?? null);
    this.rebuildSection();
    this.dirty = true;
  }

  /** Highlight a set of edges (model-mode multi-select). App owns the policy. */
  setEdgeSelection(picks: readonly BodyPick[]): void {
    this.edgePicks = picks.filter((pick) => pick.kind === "edge");
    this.rebuildEdgeSelection();
  }

  /** Highlight a set of selected faces (the shell/offset input). */
  setFaceSelection(picks: readonly BodyPick[]): void {
    this.facePicks = picks.filter(
      (pick) => pick.kind === "face" && pick.ref !== undefined,
    );
    this.rebuildFaceSelection();
  }

  private rebuildFaceSelection(): void {
    this.clearGroup(this.faceSelectionGroup);
    if (!this.mesh) return;
    for (const pick of this.facePicks) {
      this.addOverlay(this.faceSelectionGroup, pick, true);
    }
    this.dirty = true;
  }

  /**
   * Sync the single face overlay with App's face set, without firing a pick
   * callback. Toggling a face off used to leave its single selected overlay
   * behind (a stale 0.38 wash) even though the multi-set no longer had it.
   */
  setPickedFace(pick: BodyPick | null): void {
    this.selectedPick = pick?.kind === "face" ? pick : null;
    this.clearGroup(this.selectionGroup);
    if (this.selectedPick) {
      this.addOverlay(this.selectionGroup, this.selectedPick, true);
    }
    this.canvas.dataset.pickedFace =
      this.selectedPick?.ref !== undefined
        ? faceRefKey(this.selectedPick.ref)
        : "";
    this.dirty = true;
  }

  private rebuildEdgeSelection(): void {
    this.clearGroup(this.edgeSelectionGroup);
    if (!this.mesh) return;
    for (const pick of this.edgePicks) {
      this.addOverlay(this.edgeSelectionGroup, pick, true);
    }
    this.dirty = true;
  }

  /** True when the pick's stable ref still exists in the current mesh. */
  private pickExists(pick: BodyPick): boolean {
    if (!this.mesh) return false;
    if (pick.kind === "face") {
      const ref = pick.ref;
      if (!ref) return false;
      return this.mesh.faceGroups.some(
        (group) =>
          group.ref?.source === ref.source && group.ref.role === ref.role,
      );
    }
    if (pick.kind === "edge") {
      const ref = pick.edgeRef;
      if (!ref) return false;
      return this.edgeGroupForRef(ref) !== null;
    }
    return true;
  }

  /**
   * The edge group a ref names. The exact hint identity wins; after a rebuild
   * the hints may have moved, so fall back to the face pair and take the twin
   * whose midpoint is nearest the stored one.
   */
  private edgeGroupForRef(ref: EdgeRef): EdgeGroup | null {
    if (!this.mesh) return null;
    const key = edgeRefKey(ref);
    const exact = this.mesh.edgeGroups.find(
      (group) => group.ref !== undefined && edgeRefKey(group.ref) === key,
    );
    if (exact) return exact;
    const faceKey = edgeFaceKey(ref);
    const candidates = this.mesh.edgeGroups.filter(
      (group) => group.ref !== undefined && edgeFaceKey(group.ref) === faceKey,
    );
    if (candidates.length <= 1) return candidates[0] ?? null;
    const target = ref.hint.midpoint;
    if (!target) return candidates[0] ?? null;
    let best: EdgeGroup | null = null;
    let bestDistance = Infinity;
    for (const candidate of candidates) {
      const midpoint = candidate.ref?.hint.midpoint;
      if (!midpoint) continue;
      const distance = Math.hypot(
        midpoint[0] - target[0],
        midpoint[1] - target[1],
        midpoint[2] - target[2],
      );
      if (distance < bestDistance) {
        bestDistance = distance;
        best = candidate;
      }
    }
    return best ?? candidates[0] ?? null;
  }

  clearMesh(): void {
    this.clearBody();
    this.framed = false;
    this.onPick?.(null, false);
    this.dirty = true;
  }

  /** The next pointer-up is a dismissal, not a pick. */
  suppressNextClick(): void {
    this.suppressClick = true;
  }

  clearPick(): void {
    this.selectedPick = null;
    this.edgePicks = [];
    this.facePicks = [];
    this.pickCandidates = [];
    this.pickCandidateIndex = 0;
    this.clearGroup(this.selectionGroup);
    this.clearGroup(this.edgeSelectionGroup);
    this.clearGroup(this.faceSelectionGroup);
    this.canvas.dataset.pickedFace = "";
    this.dirty = true;
  }

  /** Highlight every face the given history feature introduced. */
  setFeatureHighlight(featureId: string | null, bodyId: string | null = null): void {
    if (this.featureHighlightId === featureId && this.highlightedBody === bodyId) return;
    this.highlightedBody = bodyId;
    this.canvas.dataset.selectedBody = bodyId ?? "";
    this.featureHighlightId = featureId;
    this.rebuildFeatureHighlight();
  }

  private rebuildFeatureHighlight(): void {
    this.clearGroup(this.featureGroup);
    const id = this.featureHighlightId;
    if ((!id && !this.highlightedBody) || !this.mesh) {
      this.canvas.dataset.featureHighlight = "";
      this.canvas.dataset.featureFaces = "0";
      this.canvas.dataset.featureTriangles = "0";
      this.dirty = true;
      return;
    }
    const mesh = this.mesh;
    let faces = 0;
    let triangles = 0;
    const range = mesh.bodyRanges?.find(body => body.id === this.highlightedBody);
    for (const face of mesh.faceGroups) {
      // Face roles travel with the feature that introduced them, so a join or
      // cut highlights only the geometry it added, not the whole body.
      const selected = this.highlightedBody
        ? range && face.start >= range.start && face.start < range.start + range.count
        : face.ref && bodyCreatorId(face.ref.source) === id;
      if (!selected || face.count <= 0) continue;
      faces += 1;
      triangles += face.count / 3;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(mesh.positions, 3),
      );
      geometry.setAttribute(
        "normal",
        new THREE.BufferAttribute(mesh.normals, 3),
      );
      geometry.setIndex(
        new THREE.BufferAttribute(
          mesh.indices.slice(face.start, face.start + face.count),
          1,
        ),
      );
      const material = new THREE.MeshBasicMaterial({
        color: this.highlightColor,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.DoubleSide,
      });
      const overlay = new THREE.Mesh(geometry, material);
      overlay.renderOrder = 2;
      overlay.raycast = () => {};
      this.featureGroup.add(overlay);
    }
    this.canvas.dataset.featureHighlight = id ?? "";
    this.canvas.dataset.featureFaces = String(faces);
    this.canvas.dataset.featureTriangles = String(triangles);
    this.dirty = true;
  }

  /** Show the material an offset preview adds and removes. */
  setDiff(diff: BodyDiff | null): void {
    this.diff = diff;
    this.clearGroup(this.diffGroup);
    const added = diff?.added ?? null;
    const removed = diff?.removed ?? null;
    const ghost = diff?.ghost ?? null;
    const kinds = [
      added ? "added" : "",
      removed ? "removed" : "",
      ghost ? "ghost" : "",
    ].filter(Boolean);
    this.canvas.dataset.offsetDiff = kinds.join(",");
    this.canvas.dataset.offsetDiffAdded = String(
      (added?.indices.length ?? 0) / 3,
    );
    this.canvas.dataset.offsetDiffRemoved = String(
      (removed?.indices.length ?? 0) / 3,
    );
    this.canvas.dataset.offsetDiffGhost = String(
      (ghost?.indices.length ?? 0) / 3,
    );
    const addedColor = added ? this.highlightColor : "";
    const removedColor = removed ? this.cutColor() : "";
    const ghostColor = ghost ? this.ghostColor() : "";
    this.canvas.dataset.offsetDiffColors = [
      addedColor,
      removedColor,
      ghostColor,
    ]
      .filter(Boolean)
      .join(",");
    if (added) {
      this.addDiffMesh(added, addedColor, 0.34, 3);
    }
    if (removed) {
      this.addDiffMesh(removed, removedColor, 0.3, 4);
    }
    if (ghost) {
      this.addDiffMesh(ghost, ghostColor, 0.12, 2);
    }
    this.dirty = true;
  }

  private cutColor(): string {
    const value = getComputedStyle(this.canvas)
      .getPropertyValue("--cut")
      .trim();
    return value || (this.theme === "night" ? "#e26a6a" : "#b83b3b");
  }

  private ghostColor(): string {
    const value = getComputedStyle(this.canvas)
      .getPropertyValue("--ink-3")
      .trim();
    return value || (this.theme === "night" ? "#bfc3c6" : "#47494b");
  }

  private addDiffMesh(
    mesh: { positions: Float32Array; indices: Uint32Array },
    color: string,
    opacity: number,
    renderOrder: number,
  ): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(mesh.positions, 3),
    );
    geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const overlay = new THREE.Mesh(geometry, material);
    overlay.renderOrder = renderOrder;
    overlay.raycast = () => {};
    this.diffGroup.add(overlay);
  }

  /** Show the pre-offset body as a wireframe/translucent ghost. */
  setGhostMesh(mesh: BodyMesh | null): void {
    if (this.ghostMesh === mesh && (mesh !== null || this.ghostGroup.children.length === 0)) {
      return;
    }
    this.ghostMesh = mesh;
    this.clearGroup(this.ghostGroup);
    this.canvas.dataset.offsetGhost = mesh ? "on" : "";
    if (mesh && mesh.positions.length > 0) {
      const color = this.theme === "night" ? "#c8d0da" : "#3a3a3a";
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(mesh.positions, 3),
      );
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
      const material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ghost = new THREE.Mesh(geometry, material);
      ghost.renderOrder = 0;
      ghost.raycast = () => {};
      this.ghostGroup.add(ghost);

      if (mesh.edgePositions.length > 0) {
        const edgeGeometry = new THREE.BufferGeometry();
        edgeGeometry.setAttribute(
          "position",
          new THREE.BufferAttribute(mesh.edgePositions, 3),
        );
        const edgeMaterial = new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.45,
          depthTest: false,
        });
        const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
        edges.renderOrder = 1;
        edges.raycast = () => {};
        this.ghostGroup.add(edges);
      }
    }
    this.dirty = true;
  }

  /** Dashed source face plus one normal arrow per selected offset face. */
  setOffsetHint(hint: OffsetHint | null): void {
    this.offsetHint = hint;
    this.clearGroup(this.offsetHintGroup);
    this.canvas.dataset.offsetHintSegments = hint
      ? String(hint.boundary.length / 6)
      : "";
    this.canvas.dataset.offsetHintArrows = hint
      ? String(hint.arrows.length)
      : "";
    if (!hint) {
      this.dirty = true;
      return;
    }

    if (hint.boundary.length > 0) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(hint.boundary, 3),
      );
      const material = new THREE.LineDashedMaterial({
        color: this.highlightColor,
        transparent: true,
        opacity: 0.85,
        dashSize: 1.8,
        gapSize: 1.5,
        depthTest: false,
      });
      const boundary = new THREE.LineSegments(geometry, material);
      boundary.computeLineDistances();
      boundary.renderOrder = 8;
      boundary.raycast = () => {};
      this.offsetHintGroup.add(boundary);
    }

    const color = this.edgeColor();
    for (const arrow of hint.arrows) {
      if (arrow.length < 1e-6) continue;
      const origin = new THREE.Vector3(...arrow.origin);
      const direction = new THREE.Vector3(...arrow.direction).normalize();
      const tip = origin.clone().addScaledVector(direction, arrow.length);
      const shaftGeometry = new THREE.BufferGeometry().setFromPoints([
        origin,
        tip,
      ]);
      const shaftMaterial = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 1,
        depthTest: false,
        depthWrite: false,
      });
      const shaft = new THREE.LineSegments(shaftGeometry, shaftMaterial);
      shaft.renderOrder = 9;
      shaft.raycast = () => {};
      this.offsetHintGroup.add(shaft);

      const headLength = Math.min(arrow.length * 0.28, 3);
      const headRadius = Math.max(headLength * 0.32, 0.25);
      const headGeometry = new THREE.ConeGeometry(
        headRadius,
        headLength,
        10,
      );
      const headMaterial = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 1,
        depthTest: false,
        depthWrite: false,
      });
      const head = new THREE.Mesh(headGeometry, headMaterial);
      head.position.copy(tip).addScaledVector(direction, -headLength / 2);
      head.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction,
      );
      head.renderOrder = 9;
      head.raycast = () => {};
      this.offsetHintGroup.add(head);
    }
    this.dirty = true;
  }

  listenToOrientation(listener?: (orientation: THREE.Quaternion) => void): void {
    this.cameraListener = listener;
    listener?.(this.camera.quaternion.clone());
  }

  setGuides(settings: ViewGuides): void {
    this.guides = settings;
    this.clearGroup(this.guidesGroup);
    const objects = makeGuides(settings, this.theme === "night");
    for (const object of objects) this.guidesGroup.add(object);
    this.dirty = true;
  }

  setOrbitMode(mode: OrbitMode): void {
    if (this.orbitMode === mode) return;
    this.orbitMode = mode;
    this.transition = null;
    if (mode === "upright") {
      const eye = this.camera.position.clone().sub(this.controls.target).normalize();
      if (Math.abs(eye.z) < 0.99999) this.turnTo(eye, worldZ);
    }
  }

  private visibleHeight(): number {
    if (this.camera instanceof THREE.OrthographicCamera)
      return (this.camera.top - this.camera.bottom) / this.camera.zoom;
    return (
      this.camera.position.distanceTo(this.controls.target) *
      2 *
      Math.tan(THREE.MathUtils.degToRad(this.fieldOfView / 2))
    );
  }

  setProjection(type: Projection): void {
    const old = this.camera;
    if (old instanceof THREE.OrthographicCamera === (type === "orthographic")) return;
    const h = this.visibleHeight();
    const aspect = this.canvas.clientWidth / (this.canvas.clientHeight || 1) || 1;
    const next =
      type === "orthographic"
        ? new THREE.OrthographicCamera(
            (-h * aspect) / 2,
            (h * aspect) / 2,
            h / 2,
            -h / 2,
            old.near,
            old.far,
          )
        : new THREE.PerspectiveCamera(this.fieldOfView, aspect, old.near, old.far);
    next.up.copy(old.up);
    next.position.copy(old.position);
    next.quaternion.copy(old.quaternion);
    if (next instanceof THREE.PerspectiveCamera) {
      const distance = h / (2 * Math.tan(THREE.MathUtils.degToRad(this.fieldOfView / 2)));
      next.position.sub(this.controls.target).setLength(distance).add(this.controls.target);
    } else {
      const distance = old.position.distanceTo(this.controls.target);
      this.controls.minZoom = distance / this.controls.maxDistance;
      this.controls.maxZoom = distance / this.controls.minDistance;
    }
    this.camera = next;
    this.controls.object = next;
    this.controls.update();
    this.dirty = true;
  }

  private orient(q: THREE.Quaternion): void {
    const radius = this.camera.position.distanceTo(this.controls.target);
    this.camera.position.set(0, 0, radius).applyQuaternion(q).add(this.controls.target);
    this.camera.up.set(0, 1, 0).applyQuaternion(q);
    this.camera.quaternion.copy(q);
    this.camera.updateMatrixWorld();
    this.dirty = true;
  }

  private turnTo(eye: THREE.Vector3, up: THREE.Vector3): void {
    const to = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().lookAt(eye, new THREE.Vector3(), up),
    );
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.transition = null;
      this.orient(to);
    } else this.transition = { from: this.camera.quaternion.clone(), to, start: performance.now() };
  }

  navigateTo(face?: CubeFace): void {
    this.turnTo(face?.normal ?? new THREE.Vector3(1, -1, 1), face?.up ?? worldZ);
  }

  orbit(
    from: { x: number; y: number },
    to: { x: number; y: number },
    rect: DOMRect,
    speed = 3.3,
  ): void {
    this.transition = null;
    this.orient(orbitRotation(this.camera.quaternion, this.orbitMode, from, to, rect, speed));
  }

  navigateKey(key: string): boolean {
    if (key === "Home") {
      this.navigateTo();
      return true;
    }
    const angles: Record<string, number> = {
      ArrowLeft: 1,
      ArrowRight: -1,
      ArrowUp: 1,
      ArrowDown: -1,
    };
    const step = Math.PI / 12;
    const pose = this.camera.quaternion.clone();
    if (key in angles) {
      const horizontal = key === "ArrowLeft" || key === "ArrowRight";
      const axis =
        horizontal && this.orbitMode === "upright"
          ? worldZ
          : new THREE.Vector3(horizontal ? 0 : 1, horizontal ? 1 : 0, 0).applyQuaternion(pose);
      pose.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angles[key]! * step));
    } else if (this.orbitMode === "free" && ["q", "e"].includes(key.toLowerCase())) {
      pose.multiply(
        new THREE.Quaternion().setFromAxisAngle(worldZ, key.toLowerCase() === "q" ? step : -step),
      );
    } else return false;
    this.transition = null;
    this.orient(pose);
    return true;
  }

  /** Look squarely at the selected support while retaining the current magnification. */
  lookAtPlane(frame: PlaneFrame, center = new THREE.Vector3(...frame.origin)): void {
    this.camera.position.add(center.clone().sub(this.controls.target));
    this.controls.target.copy(center);
    this.turnTo(new THREE.Vector3(...frame.normal), new THREE.Vector3(...frame.yAxis));
  }

  private selectedProfileBounds(): THREE.Box3 {
    const box = new THREE.Box3();
    for (const mesh of this.profileMeshes) {
      if (mesh.userData.selected) box.expandByObject(mesh);
    }
    return box;
  }

  lookAtProfile(frame: PlaneFrame): void {
    const bounds = this.selectedProfileBounds();
    if (!bounds.isEmpty()) this.lookAtPlane(frame, bounds.getCenter(new THREE.Vector3()));
  }

  frameSelection(picks: readonly BodyPick[]): void {
    // A model profile selection belongs to one visible sketch. Face groups can
    // share a logical face ref, so include every triangle range with that ref.
    const box = picks.length ? new THREE.Box3() : this.selectedProfileBounds();
    const point = new THREE.Vector3();
    const faceKeys = new Set(picks.flatMap(pick => pick.ref ? [faceRefKey(pick.ref)] : []));
    const mesh = this.mesh;
    if (mesh && faceKeys.size) {
      for (const group of mesh.faceGroups) {
        if (!group.ref || !faceKeys.has(faceRefKey(group.ref))) continue;
        for (let i = group.start; i < group.start + group.count; i++) {
          box.expandByPoint(point.fromArray(mesh.positions, mesh.indices[i]! * 3));
        }
      }
    }
    for (const pick of picks) {
      if (mesh && pick.edgeRef) {
        const group = this.edgeGroupForRef(pick.edgeRef);
        if (!group) continue;
        const positions = edgePositionsForGroup(mesh, group, this.edgeUnit);
        for (let i = 0; i < positions.length; i += 3) box.expandByPoint(point.fromArray(positions, i));
      } else if (pick.datumId) {
        const plane = this.datums.children.find(child => child.userData.datumId === pick.datumId);
        if (plane) box.expandByObject(plane);
      }
    }
    this.fitBox(box);
  }

  /** Keep the existing view while browsing nearby occurrences. Bring off-screen parts into view. */
  revealBounds(bounds: BodyMesh["stats"]["bounds"]): void {
    const [x0, y0, z0, x1, y1, z1] = bounds;
    const box = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
    this.camera.updateMatrixWorld();
    const centre = box.getCenter(new THREE.Vector3()).project(this.camera);
    if (Math.abs(centre.x) > 0.9 || Math.abs(centre.y) > 0.9 || Math.abs(centre.z) > 1) this.fitBox(box);
  }

  private fitBox(box: THREE.Box3): void {
    const point = new THREE.Vector3();
    if (box.isEmpty()) return;
    const aspect = this.canvas.clientWidth / (this.canvas.clientHeight || 1);
    const halfAngle = THREE.MathUtils.degToRad(this.fieldOfView / 2);
    const halfFitAngle = Math.atan(Math.tan(halfAngle) * Math.min(aspect, 1));
    const radius = box.getSize(point).length() / 2;
    const distance = THREE.MathUtils.clamp(1.15 * radius / Math.sin(halfFitAngle),
      this.controls.minDistance, this.controls.maxDistance);
    this.transition = null;
    this.placeCamera(box.getCenter(new THREE.Vector3()), this.camera.getWorldDirection(point).negate(), distance);
  }

  frameAll(): void {
    // Fit always returns to the modeling convention, even after a normal-view
    // preset used the plane's Y as camera up.
    this.camera.up.set(0, 0, 1);
    this.frameContents(new THREE.Vector3(0.9, -1.15, 0.75));
  }

  /**
   * Frame the body and the sketch overlay from an oblique view of `frame`'s
   * plane (DRAFT_VIEW §2.4). A world isometric hides an inclined sketch plane;
   * leaning on the frame's own axes keeps the profile readable without
   * switching to the flat sketch camera. `null` falls back to the world iso.
   */
  frameDraft(frame?: PlaneFrame | null): void {
    if (!frame) {
      this.frameAll();
      return;
    }
    // The modeling convention is Z-up; an oblique view has no pole problem.
    this.camera.up.set(0, 0, 1);
    const direction = new THREE.Vector3(...frame.xAxis)
      .multiplyScalar(0.9)
      .addScaledVector(new THREE.Vector3(...frame.yAxis), -1.15)
      .addScaledVector(new THREE.Vector3(...frame.normal), 0.75);
    this.frameContents(direction);
  }

  /**
   * The `look at sketch` preset: normal to the draft plane, still in the model
   * scene (DRAFT_VIEW §3). `null` means the default XY plane.
   */
  frameDraftNormal(frame?: PlaneFrame | null): void {
    // Use the plane's own +Y as screen-up. Looking along Z with up Z is a
    // gimbal pole and rolls the view unpredictably; the frame's Y is
    // perpendicular to the normal by construction, so it is always safe and
    // keeps the sketch's Y up on screen.
    this.camera.up.set(
      ...(frame ? frame.yAxis : ([0, 1, 0] as const)),
    );
    this.frameContents(
      frame
        ? new THREE.Vector3(...frame.normal)
        : new THREE.Vector3(0, 0, 1),
    );
  }

  private frameContents(direction: THREE.Vector3): void {
    if (direction.lengthSq() === 0) direction.set(0.9, -1.15, 0.75);
    this.transition = null;
    const box = new THREE.Box3().setFromObject(this.body);
    const sketchBox = new THREE.Box3().setFromObject(this.sketch);
    if (box.isEmpty()) box.copy(sketchBox);
    else if (!sketchBox.isEmpty()) box.union(sketchBox);
    if (box.isEmpty()) return;

    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getSize(new THREE.Vector3()).length() / 2;
    const distance = (radius / Math.sin(THREE.MathUtils.degToRad(this.fieldOfView / 2))) * 1.6;
    this.placeCamera(center, direction, distance);
  }

  private placeCamera(center: THREE.Vector3, direction: THREE.Vector3, distance: number): void {
    if (this.camera instanceof THREE.OrthographicCamera) {
      this.camera.zoom = (this.camera.top-this.camera.bottom) / (2*distance*Math.tan(THREE.MathUtils.degToRad(this.fieldOfView/2)));
      this.camera.updateProjectionMatrix();
      this.controls.minZoom = this.camera.zoom*distance/this.controls.maxDistance;
      this.controls.maxZoom = this.camera.zoom*distance/this.controls.minDistance;
    }

    this.camera.position
      .copy(center)
      .addScaledVector(direction.normalize(), distance);
    this.controls.target.copy(center);
    this.controls.update();
    this.dirty = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.controls.removeEventListener("change", this.onCameraChange);
    this.controls.dispose();
    this.clearGroup(this.datumPoints);
    this.clearGroup(this.datumAxes);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerCancel);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.cancelMarquee();
    this.clearBody();
    this.clearGroup(this.ghostGroup);
    this.clearGroup(this.offsetHintGroup);
    this.clearGroup(this.diffGroup);
    this.clearGroup(this.extrudeHandleGroup);
    this.clearSketchOverlay();
    this.clearEnvironment();
    this.clearGroup(this.guidesGroup);
    this.renderer.dispose();
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.active) return;
    this.transition = null;
    if (!event.isPrimary && event.pointerType === "touch") {
      this.orbitDrag = null;
      this.pointerStart = null;
      return;
    }
    const modified = event.ctrlKey || event.metaKey || event.shiftKey;
    if (event.button === 2 && modified && this.pickTool === "select") {
      this.orbitDrag = {id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
    }
    if (event.button !== 0) return;
    if (
      this.angleHandle &&
      this.pickTool === "select" &&
      this.hitAngleHandle(event)
    ) {
      this.angleHandleDrag = { pointerId: event.pointerId };
      this.pointerStart = null;
      this.controls.enabled = false;
      this.canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    const handle = this.extrudeHandle && this.pickTool === "select" ? this.hitExtrudeHandle(event) : null;
    if (handle) {
      this.extrudeHandleDrag = { pointerId: event.pointerId, reverse: handle === "reverse" };
      this.pointerStart = null;
      this.controls.enabled = false;
      this.canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    if (this.pickTool !== "select") {
      if (!this.mesh && this.profilePickFrame === undefined) return;
      // A press starts a marquee. If it never moves, pointer-up falls through
      // to a normal pick (see onPointerUp), so a marquee tool can refine its
      // own selection without switching tools.
      this.setHover(null);
      this.marquee = {
        tool: this.pickTool,
        additive: event.shiftKey,
        pointerId: event.pointerId,
        points: [this.localPoint(event)],
      };
      this.canvas.setPointerCapture(event.pointerId);
      this.updateMarquee();
      return;
    }
    if (!modified) this.orbitDrag = {id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
    this.pointerStart = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
    };
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.active || this.disposed) return;
    if (this.angleHandleDrag) {
      if (event.pointerId !== this.angleHandleDrag.pointerId) return;
      const angle = this.angleHandleAngleAt(event);
      if (angle !== null) this.onAngleHandleAngle?.(angle);
      return;
    }
    if (this.extrudeHandleDrag) {
      if (event.pointerId !== this.extrudeHandleDrag.pointerId) return;
      const height = this.extrudeHandleHeightAt(event);
      if (height !== null) this.onExtrudeHandleHeight?.(height, this.extrudeHandleDrag.reverse);
      return;
    }
    if (this.marquee) {
      this.updateMarquee(this.localPoint(event));
      return;
    }
    const drag = this.orbitDrag;
    if (drag && drag.id === event.pointerId && event.buttons) {
      const next = { x:event.clientX, y:event.clientY };
      if (drag.moved || Math.hypot(next.x-drag.x,next.y-drag.y) > 4) {
        this.pointerStart = null;
        this.orbit(drag, next, this.canvas.getBoundingClientRect(), Math.PI*2*this.controls.rotateSpeed);
        this.orbitDrag = {id:event.pointerId,...next,moved:true};
      }
      return;
    }
    if (this.profilePickFrame !== undefined) {
      // Region hover is region-aware in App; never show a body face/edge
      // behind the draft while the profile pick owns the canvas.
      this.setHover(null);
      this.onProfileHover?.(
        this.profilePointAt(event.clientX, event.clientY),
      );
      return;
    }
    if (event.buttons !== 0) {
      this.setHover(null);
      return;
    }
    this.setHover(this.pickAt(event));
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (this.orbitDrag?.id === event.pointerId) this.orbitDrag = null;
    if (!this.active || this.disposed) return;
    if (this.angleHandleDrag) {
      if (event.pointerId !== this.angleHandleDrag.pointerId) return;
      this.angleHandleDrag = null;
      this.controls.enabled = this.pickTool === "select";
      this.onAngleHandleEnd?.();
      return;
    }
    if (this.extrudeHandleDrag) {
      if (event.pointerId !== this.extrudeHandleDrag.pointerId) return;
      this.extrudeHandleDrag = null;
      this.controls.enabled = this.pickTool === "select";
      this.onExtrudeHandleEnd?.();
      return;
    }
    if (this.suppressClick) {
      this.suppressClick = false;
      this.pointerStart = null;
      return;
    }
    if (this.marquee) {
      const marquee = this.marquee;
      if (marquee.pointerId !== event.pointerId) return;
      const end = this.localPoint(event);
      this.updateMarquee(end);
      // A click with a marquee tool is a normal pick. Check the marquee's
      // shape, not the end-to-start distance: a closed lasso ends where it
      // began but is not a click.
      const empty =
        marquee.tool === "box"
          ? marquee.points.length < 2 ||
            boxIsEmpty(
              boxBetween(marquee.points[0]!, marquee.points[1]!),
            )
          : polygonIsEmpty(marquee.points);
      if (empty) {
        // The natural refine gesture: box everything, then Shift-click one
        // face/edge away without switching tools.
        this.cancelMarquee();
        this.commitClickPick(event);
        return;
      }
      if (this.profilePickFrame !== undefined) {
        const points = this.profileMarqueePoints();
        const additive = marquee.additive;
        this.cancelMarquee();
        if (points && points.length >= 3) {
          this.onProfileMarquee?.(points, additive, marquee.tool);
        }
        return;
      }
      const { picks, additive } = this.marqueeResult();
      this.cancelMarquee();
      this.onMarquee?.(picks, additive);
      return;
    }
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || start.pointerId !== event.pointerId || event.button !== 0) {
      return;
    }
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) {
      return;
    }
    if (this.profilePickFrame !== undefined) {
      this.onProfilePick?.(
        this.profilePointAt(event.clientX, event.clientY),
        event.shiftKey,
      );
      return;
    }
    this.commitClickPick(event);
  };

  /** A single click pick, with Select Other cycling for overlapping hits. */
  private commitClickPick(event: PointerEvent): void {
    if (this.profilePickFrame !== undefined) {
      this.onProfilePick?.(
        this.profilePointAt(event.clientX, event.clientY),
        event.shiftKey,
      );
      return;
    }
    const { candidates, ...info } = this.pickCandidatesAt(event);
    const sameOverlap =
      !event.shiftKey &&
      candidates.length > 1 &&
      candidates.length === this.pickCandidates.length &&
      candidates.every(
        (candidate, index) =>
          candidate.id === this.pickCandidates[index]?.id,
      ) &&
      Math.abs(info.x - this.pickCursor.x) <= 6 &&
      Math.abs(info.y - this.pickCursor.y) <= 6;
    this.pickCandidates = [...candidates];
    this.pickCursor = { x: info.x, y: info.y };
    this.pickCandidateIndex = sameOverlap
      ? (this.pickCandidateIndex + 1) % candidates.length
      : 0;
    this.selectPick(
      candidates[this.pickCandidateIndex] ?? null,
      event.shiftKey,
      {
        ...info,
        candidates,
        index: this.pickCandidateIndex,
      },
    );
  }

  private onPointerCancel = (): void => {
    this.orbitDrag = null;
    if (this.angleHandleDrag) {
      this.angleHandleDrag = null;
      this.controls.enabled = this.pickTool === "select";
      this.onAngleHandleEnd?.();
    }
    if (this.extrudeHandleDrag) {
      this.extrudeHandleDrag = null;
      this.controls.enabled = this.pickTool === "select";
      this.onExtrudeHandleEnd?.();
    }
    this.pointerStart = null;
    this.suppressClick = false;
    this.cancelMarquee();
    this.setHover(null);
  };

  private onPointerLeave = (): void => {
    if (this.marquee) return;
    this.pointerStart = null;
    this.suppressClick = false;
    this.setHover(null);
    if (this.profilePickFrame !== undefined) this.onProfileHover?.(null);
  };

  /** Change the selection gesture. Box/lasso take over the drag. */
  setPickTool(tool: ModelPickTool): void {
    // Runtime guard: a bad key mapping once left this as "v".
    if (tool !== "select" && tool !== "box" && tool !== "lasso") return;
    if (this.pickTool === tool) return;
    this.pickTool = tool;
    this.canvas.dataset.pickTool = tool;
    // Orbit must not fight the marquee drag (it listens on the same canvas),
    // but the wheel still zooms while a marquee tool is active.
    const select = tool === "select";
    this.orbitDrag = null;
    this.controls.enablePan = select;
    this.cancelMarquee();
    this.setHover(null);
  }

  /** Change what the cursor may pick; the current selection is untouched. */
  setPickFilter(filter: ModelPickFilter | "support"): void {
    if (this.pickFilter === filter) return;
    this.pickFilter = filter;
    // The previous hover may be a kind the new filter excludes.
    this.setHover(null);
    this.dirty = true;
  }

  /**
   * Arm or clear the draft profile pick. While armed, a click resolves onto
   * the sketch plane and is delivered through `onProfilePick` instead of the
   * ordinary body pick; `frame` null means the default XY plane.
   */
  setProfilePick(enabled: boolean, frame?: PlaneFrame | null): void {
    this.profilePickFrame = enabled ? frame ?? null : undefined;
    this.canvas.dataset.profilePick = enabled ? "on" : "off";
    this.setHover(null);
    this.dirty = true;
  }

  /** A client point projected onto the sketch plane, in local coordinates. */
  private profilePointAt(
    clientX: number,
    clientY: number,
  ): [number, number] | null {
    const rect = this.canvas.getBoundingClientRect();
    return this.profilePointAtLocal(
      clientX - rect.left,
      clientY - rect.top,
    );
  }

  /** Local canvas coordinates → the same point on the sketch plane. */
  private profilePointAtLocal(
    localX: number,
    localY: number,
  ): [number, number] | null {
    if (this.profilePickFrame === undefined) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new THREE.Vector2(
      (localX / rect.width) * 2 - 1,
      -(localY / rect.height) * 2 + 1,
    );
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(ndc, this.camera);
    const frame = this.profilePickFrame;
    const normal = new THREE.Vector3(
      frame ? frame.normal[0] : 0,
      frame ? frame.normal[1] : 0,
      frame ? frame.normal[2] : 1,
    );
    const origin = new THREE.Vector3(
      frame ? frame.origin[0] : 0,
      frame ? frame.origin[1] : 0,
      frame ? frame.origin[2] : 0,
    );
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      normal,
      origin,
    );
    const hit = this.raycaster.ray.intersectPlane(
      plane,
      new THREE.Vector3(),
    );
    if (!hit) return null;
    const local = hit.sub(origin);
    return [
      local.dot(
        new THREE.Vector3(
          frame ? frame.xAxis[0] : 1,
          frame ? frame.xAxis[1] : 0,
          frame ? frame.xAxis[2] : 0,
        ),
      ),
      local.dot(
        new THREE.Vector3(
          frame ? frame.yAxis[0] : 0,
          frame ? frame.yAxis[1] : 1,
          frame ? frame.yAxis[2] : 0,
        ),
      ),
    ];
  }

  /** The in-progress marquee as a local sketch-plane polygon. */
  private profileMarqueePoints():
    | Array<[number, number]>
    | null {
    const marquee = this.marquee;
    if (!marquee || marquee.points.length === 0) return null;
    const project = (point: ScreenPoint): [number, number] | null =>
      this.profilePointAtLocal(point.x, point.y);
    if (marquee.tool === "box") {
      const box = boxBetween(
        marquee.points[0]!,
        marquee.points[1] ?? marquee.points[0]!,
      );
      const corners: ScreenPoint[] = [
        { x: box.minX, y: box.minY },
        { x: box.maxX, y: box.minY },
        { x: box.maxX, y: box.maxY },
        { x: box.minX, y: box.maxY },
      ];
      const points = corners.map(project);
      if (points.some((point) => point === null)) return null;
      return points as Array<[number, number]>;
    }
    const points = marquee.points.map(project);
    if (points.some((point) => point === null)) return null;
    return points as Array<[number, number]>;
  }

  /** Advance the Select Other chip to the next overlapping candidate. */
  cyclePick(): void {
    if (this.pickCandidates.length < 2) return;
    this.pickCandidateIndex =
      (this.pickCandidateIndex + 1) % this.pickCandidates.length;
    const pick = this.pickCandidates[this.pickCandidateIndex] ?? null;
    this.selectPick(pick, false, {
      candidates: this.pickCandidates,
      index: this.pickCandidateIndex,
      ...this.pickCursor,
      blocked: false,
    });
  }

  private pickAt(event: PointerEvent): BodyPick | null {
    return this.pickCandidatesAt(event).candidates[0] ?? null;
  }

  /**
   * Every overlapping pick at the cursor. Edges win by depth but stay in the
   * list so Select Other can reach the face behind them; the filter removes
   * disallowed kinds and reports the hit as blocked instead of clearing.
   */
  private pickCandidatesAt(event: PointerEvent): {
    candidates: BodyPick[];
    x: number;
    y: number;
    blocked: boolean;
  } {
    const none = { candidates: [], x: 0, y: 0, blocked: false };
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return none;
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const ndc = new THREE.Vector2(
      (x / rect.width) * 2 - 1,
      -(y / rect.height) * 2 + 1,
    );
    // The controls move the camera between render frames, so its world matrix
    // can be stale here. Raycasting with a stale matrix makes the same screen
    // point resolve to different edges (at a corner) depending on frame
    // timing: hover and click disagree, and picking looks random.
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(ndc, this.camera);

    const pixelSize = this.visibleHeight() / Math.max(1,rect.height);
    const threshold = Math.max(0.35, pixelSize * 8);
    this.raycaster.params.Line.threshold = threshold;

    const capDistance = this.sectionPlane && this.sectionCaps.visible ? this.raycaster.intersectObjects(this.sectionCaps.children, false)[0]?.distance : undefined;
    const visibleHit = (hit: THREE.Intersection) => (!this.sectionPlane || this.sectionPlane.distanceToPoint(hit.point) >= -1e-6) &&
      (capDistance === undefined || hit.distance <= capDistance + 0.001);
    const faceHit = this.body.visible && this.solid ? this.raycaster.intersectObject(this.solid, false).find(visibleHit) : null;
    const datumHit =
      this.raycaster.intersectObjects(this.datums.children, false).find(visibleHit) ?? null;
    // Several edges can be inside the ray's line threshold at a corner. Pick
    // the one visually nearest the cursor, with the stable ref key as the
    // tie-break, so the same pixel always resolves to the same edge instead of
    // depending on ray-distance ordering (hover and click must agree).
    const edgeHits = (this.body.visible && this.edges ? this.raycaster.intersectObject(this.edges, false) : [])
      .filter(visibleHit)
      .filter((hit) => !faceHit || hit.distance <= faceHit.distance + threshold)
      .map((hit) => {
        const group = edgeGroupForVertex(
          this.mesh!,
          hit.index ?? 0,
          this.edgeUnit,
        );
        if (!group) return null;
        const pick = edgePick(group);
        return {
          pick,
          screen: this.screenDistanceTo(hit.point, x, y, rect),
          key: pick.edgeRef ? edgeRefKey(pick.edgeRef) : pick.id,
        };
      })
      .filter(
        (
          candidate,
        ): candidate is {
          pick: BodyPick;
          screen: number;
          key: string;
        } => candidate !== null,
      )
      .sort((a, b) =>
        Math.abs(a.screen - b.screen) < 0.5
          ? a.key.localeCompare(b.key)
          : a.screen - b.screen,
      );
    const edgePickValue = edgeHits[0]?.pick ?? null;

    const facePickValue =
      faceHit && typeof faceHit.faceIndex === "number"
        ? (() => {
            const group = faceGroupForTriangle(this.mesh!, faceHit.faceIndex);
            if (!group) return null;
            const body = this.mesh!.bodyRanges?.find(range => group.start >= range.start && group.start < range.start + range.count);
            return { ...facePick(group), bodyId: body?.id };
          })()
        : null;
    const datumPickValue =
      datumHit &&
      (!faceHit || datumHit.distance <= faceHit.distance + threshold) &&
      typeof datumHit.object.userData.datumId === "string"
        ? datumPick(datumHit.object.userData.datumId)
        : null;

    const hits: BodyPick[] = [];
    if (this.pickFilter === "edges") {
      if (edgePickValue) hits.push(edgePickValue);
    } else if (this.pickFilter === "faces") {
      if (facePickValue) hits.push(facePickValue);
    } else {
      if (this.pickFilter !== "support" && edgePickValue) hits.push(edgePickValue);
      if (datumPickValue) hits.push(datumPickValue);
      if (facePickValue) hits.push(facePickValue);
    }
    if (this.pickFilter === "profiles") hits.length = 0;
    if (this.modelProfilesPickable && (this.pickFilter === "all" || this.pickFilter === "profiles")) {
      const profiles = this.raycaster.intersectObjects(this.profileMeshes, false);
      const visible = profiles.filter(visibleHit).filter(hit => !faceHit || hit.distance <= faceHit.distance + 0.005);
      const front: BodyPick[] = [];
      for (const hit of visible) {
        const pick: BodyPick = hit.object.userData.profile;
        if (!faceHit || hit.distance < faceHit.distance - 0.005) front.push(pick);
        else hits.push(pick); // A coplanar face and its sketch are both available to Select Other.
      }
      hits.unshift(...front);
    }
    // Dedupe by id without reordering the depth priority.
    const candidates = hits.filter(
      (pick, index) => hits.findIndex((other) => other.id === pick.id) === index,
    );
    const blocked =
      candidates.length === 0 &&
      Boolean(faceHit || edgeHits.length > 0 || datumHit);
    return { candidates, x, y, blocked };
  }

  private localPoint(event: PointerEvent): ScreenPoint {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  /** Draw the in-progress box or lasso in stage coordinates. */
  private updateMarquee(point?: ScreenPoint): void {
    const marquee = this.marquee;
    if (!marquee) return;
    if (point) {
      if (marquee.tool === "lasso") {
        const previous = marquee.points[marquee.points.length - 1];
        if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) > 2) {
          marquee.points.push(point);
        }
      } else {
        marquee.points[1] = point;
      }
    }
    const el =
      this.marqueeEl ??
      (() => {
        const created = document.createElement("div");
        created.className = "model-marquee";
        created.dataset.testid = "model-marquee";
        created.style.position = "absolute";
        created.style.pointerEvents = "none";
        created.style.zIndex = "6";
        this.canvas.parentElement?.appendChild(created);
        this.marqueeEl = created;
        return created;
      })();

    if (marquee.tool === "box") {
      const box = boxBetween(
        marquee.points[0]!,
        marquee.points[1] ?? marquee.points[0]!,
      );
      el.replaceChildren();
      el.style.left = `${box.minX}px`;
      el.style.top = `${box.minY}px`;
      el.style.width = `${box.maxX - box.minX}px`;
      el.style.height = `${box.maxY - box.minY}px`;
      el.style.border = `1px dashed ${this.highlightColor}`;
      el.style.background = `${this.highlightColor}1f`;
      return;
    }

    el.style.left = "0";
    el.style.top = "0";
    el.style.width = "100%";
    el.style.height = "100%";
    el.style.border = "none";
    el.style.background = "none";
    const rect = this.canvas.getBoundingClientRect();
    el.innerHTML = `<svg width="${rect.width}" height="${rect.height}" style="display:block"><polyline fill="${this.highlightColor}1f" stroke="${this.highlightColor}" stroke-width="1" stroke-dasharray="3 3" points="${marquee.points
      .map((item) => `${item.x.toFixed(1)},${item.y.toFixed(1)}`)
      .join(" ")}" /></svg>`;
  }

  private cancelMarquee(): void {
    if (this.marquee) {
      const pointerId = this.marquee.pointerId;
      this.marquee = null;
      if (this.canvas.hasPointerCapture(pointerId)) {
        this.canvas.releasePointerCapture(pointerId);
      }
    }
    this.marqueeEl?.remove();
    this.marqueeEl = null;
  }

  /** Edges enclosed by the box or touched by the lasso. */
  private marqueeResult(): { picks: BodyPick[]; additive: boolean } {
    const marquee = this.marquee;
    const none = { picks: [], additive: marquee?.additive ?? false };
    if (!marquee || !this.body.visible || !this.mesh || !this.edges) return none;
    const rect = this.canvas.getBoundingClientRect();
    const points = marquee.points;
    if (marquee.tool === "box") {
      if (points.length < 2 || boxIsEmpty(boxBetween(points[0]!, points[1]!))) {
        return none;
      }
    } else if (polygonIsEmpty(points)) {
      return none;
    }
    this.camera.updateMatrixWorld();
    const box =
      marquee.tool === "box" ? boxBetween(points[0]!, points[1]!) : null;
    const picks = new Map<string, BodyPick>();
    if (this.pickFilter === "profiles") return none;
    if (this.pickFilter === "faces") {
      for (const group of this.mesh.faceGroups) {
        if (!group.ref) continue;
        const triangles = this.projectFace(group, rect);
        if (!triangles) continue;
        const hit = box
          ? triangles.every((triangle) =>
              triangle.every((point) => pointInBox(point, box)),
            )
          : triangles.some((triangle) =>
              polylineTouchesPolygon(
                [...triangle, triangle[0]!],
                points,
              ),
            );
        if (!hit) continue;
        picks.set(faceRefKey(group.ref), facePick(group));
      }
    } else {
      for (const group of this.mesh.edgeGroups) {
        if (!group.ref) continue;
        const segments = edgePositionsForGroup(this.mesh, group, this.edgeUnit);
        const pieces: ScreenPoint[][] = [];
        for (let i = 0; i + 5 < segments.length; i += 6) {
          const points = [new THREE.Vector3().fromArray(segments, i), new THREE.Vector3().fromArray(segments, i + 3)];
          const visible = this.sectionPlane ? clipPolygon(points, this.sectionPlane) : points;
          if (visible.length < 2) continue;
          const projected = visible.slice(0, 2).map(p => this.projectPoint(p, rect));
          if (projected[0] && projected[1]) pieces.push([projected[0], projected[1]]);
        }
        const hit = pieces.length && (box ? pieces.every(piece => polylineInBox(piece, box))
          : pieces.some(piece => polylineTouchesPolygon(piece, points)));
        if (!hit) continue;
        picks.set(edgeRefKey(group.ref), edgePick(group));
      }
    }
    // A stable order keeps the selection (and its popover list) deterministic.
    return {
      picks: [...picks.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, pick]) => pick),
      additive: marquee.additive,
    };
  }

  /**
   * The face's mesh triangles as screen-space point triples. A face with any
   * triangle behind the camera is skipped (its projection is meaningless).
   */
  private projectFace(
    group: { start: number; count: number },
    rect: DOMRect,
  ): Array<[ScreenPoint, ScreenPoint, ScreenPoint]> | null {
    if (!this.mesh) return null;
    const positions = this.mesh.positions;
    const indices = this.mesh.indices;
    this.camera.updateMatrixWorld();
    const triangles: Array<[ScreenPoint, ScreenPoint, ScreenPoint]> = [];
    for (let i = group.start; i + 2 < group.start + group.count; i += 3) {
      const corners = [0, 1, 2].map(j => new THREE.Vector3().fromArray(positions, indices[i + j]! * 3));
      const polygon = this.sectionPlane ? clipPolygon(corners, this.sectionPlane) : corners;
      const projected = polygon.map(p => this.projectPoint(p, rect));
      for (let j = 1; j + 1 < projected.length; j++) {
        const a = projected[0], b = projected[j], c = projected[j + 1];
        if (!a || !b || !c) return null;
        triangles.push([a, b, c]);
      }
    }
    return triangles.length ? triangles : null;
  }

  private projectPoint(point: THREE.Vector3, rect: DOMRect): ScreenPoint | null {
    if (point.clone().applyMatrix4(this.camera.matrixWorldInverse).z > -this.camera.near) return null;
    point.project(this.camera);
    return { x: (point.x * 0.5 + 0.5) * rect.width, y: (-point.y * 0.5 + 0.5) * rect.height };
  }

  /** Cursor distance in CSS pixels from a world point on the canvas. */
  private screenDistanceTo(
    point: THREE.Vector3,
    x: number,
    y: number,
    rect: DOMRect,
  ): number {
    const projected = point.clone().project(this.camera);
    return Math.hypot(
      (projected.x * 0.5 + 0.5) * rect.width - x,
      (-projected.y * 0.5 + 0.5) * rect.height - y,
    );
  }

  private setHover(pick: BodyPick | null): void {
    if ((this.hoverPick?.id ?? null) === (pick?.id ?? null)) return;
    for (const mesh of this.profileMeshes) {
      mesh.material.opacity = mesh.userData.selected ? 0.18 : mesh.userData.profile.id === pick?.id ? 0.13 : 0.018;
    }
    this.hoverPick = pick;
    this.clearGroup(this.hoverGroup);
    if (pick) this.addOverlay(this.hoverGroup, pick, false);
    this.canvas.dataset.hoverKind = pick?.kind ?? "";
    this.canvas.dataset.hoverId = pick?.id ?? "";
    this.canvas.dataset.hoverEdgeLength =
      pick?.kind === "edge" && pick.edgeRef?.hint.length !== undefined
        ? String(pick.edgeRef.hint.length)
        : "";
    this.canvas.dataset.hoverEdgeRef =
      pick?.kind === "edge" && pick.edgeRef
        ? JSON.stringify(pick.edgeRef)
        : "";
    this.dirty = true;
  }

  private selectPick(
    pick: BodyPick | null,
    additive = false,
    info?: PickInfo,
  ): void {
    if (info?.blocked) {
      // The filter excluded the hit; keep the current selection.
      this.onPick?.(null, additive, info);
      return;
    }
    // Edges are multi-selectable; App drives their highlight set and the
    // additive policy. Faces/datum remain a single selected pick.
    if (pick?.kind !== "edge") {
      this.selectedPick = pick;
      this.clearGroup(this.selectionGroup);
      if (pick) this.addOverlay(this.selectionGroup, pick, true);
      this.canvas.dataset.pickedFace =
        pick?.kind === "face" && pick.ref ? faceRefKey(pick.ref) : "";
    }
    this.dirty = true;
    this.onPick?.(pick, additive, info);
  }

  private rebuildSelectionOverlays(): void {
    const hover = this.hoverPick;
    const selected = this.selectedPick;
    this.clearGroup(this.hoverGroup);
    this.clearGroup(this.selectionGroup);
    if (hover) this.addOverlay(this.hoverGroup, hover, false);
    if (selected) this.addOverlay(this.selectionGroup, selected, true);
    this.rebuildEdgeSelection();
    this.rebuildFaceSelection();
    this.dirty = true;
  }

  private addOverlay(
    group: THREE.Group,
    pick: BodyPick,
    selected: boolean,
  ): void {
    if (pick.kind === "profile" || (!this.body.visible && pick.kind !== "datum")) return;
    if (pick.kind === "datum") {
      const datum = pick.datumId ? this.datumByFeature.get(pick.datumId) : null;
      if (!datum) return;
      const size = 84;
      const matrix = new THREE.Matrix4()
        .makeBasis(
          new THREE.Vector3(...datum.frame.xAxis),
          new THREE.Vector3(...datum.frame.yAxis),
          new THREE.Vector3(...datum.frame.normal),
        )
        .setPosition(new THREE.Vector3(...datum.frame.origin));
      const geometry = new THREE.PlaneGeometry(size, size);
      geometry.applyMatrix4(matrix);
      const material = new THREE.MeshBasicMaterial({
        color: this.highlightColor,
        transparent: true,
        opacity: selected ? 0.3 : 0.14,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const overlay = new THREE.Mesh(geometry, material);
      overlay.renderOrder = selected ? 5 : 4;
      overlay.raycast = () => {};
      group.add(overlay);
      return;
    }

    if (!this.mesh) return;

    if (pick.kind === "face") {
      const face = this.mesh.faceGroups.find(
        (candidate) =>
          candidate.faceId === pick.faceId &&
          (pick.origin === undefined || candidate.origin === pick.origin),
      );
      if (!face || face.count <= 0) return;

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(this.mesh.positions, 3),
      );
      geometry.setAttribute(
        "normal",
        new THREE.BufferAttribute(this.mesh.normals, 3),
      );
      geometry.setIndex(
        new THREE.BufferAttribute(
          this.mesh.indices.slice(face.start, face.start + face.count),
          1,
        ),
      );
      const material = new THREE.MeshBasicMaterial({
        color: this.highlightColor,
        transparent: true,
        opacity: selected ? 0.38 : 0.2,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.DoubleSide,
      });
      const overlay = new THREE.Mesh(geometry, material);
      overlay.renderOrder = selected ? 4 : 3;
      overlay.raycast = () => {};
      group.add(overlay);
      return;
    }

    const edge = pick.edgeRef
      ? this.edgeGroupForRef(pick.edgeRef)
      : this.mesh.edgeGroups.find(
          (candidate) => candidate.edgeId === pick.edgeId,
        );
    if (!edge) return;
    const positions = edgePositionsForGroup(this.mesh, edge, this.edgeUnit);
    if (positions.length < 6) return;

    // WebGL ignores LineBasicMaterial.linewidth. Use Line2's screen-space
    // quads for the wash and its ink centerline. Both layers follow the same
    // tessellated edge and respect occlusion by nearer faces.
    const addLine = (
      color: string | number,
      width: number,
      opacity: number,
      renderOrder: number,
    ): void => {
      const geometry = new LineSegmentsGeometry();
      geometry.setPositions(Array.from(positions));
      const material = new LineMaterial({
        color,
        linewidth: width,
        transparent: true,
        opacity,
        // Blend the wash once per visible sample, including where two round
        // caps meet on a curve or the hovered edge is already selected.
        stencilWrite: opacity < 1,
        stencilRef: 1,
        stencilFunc: THREE.NotEqualStencilFunc,
        stencilZPass: THREE.ReplaceStencilOp,
        // The pair sits slightly in front of the body so it reads on its own
        // face, but it still respects other geometry: a selected edge behind a
        // cylinder must not paint over it.
        depthTest: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        resolution: new THREE.Vector2(
          Math.max(1, this.canvas.clientWidth),
          Math.max(1, this.canvas.clientHeight),
        ),
      });
      // The expanded stroke straddles the edge. On a sloped face its near
      // half can sink into the face. Lift only its depth by one stroke radius
      // at this projection and zoom, keeping the centerline fixed on screen.
      material.vertexShader = material.vertexShader.replace("gl_Position = clip;", `
        vec4 edgeView = position.y < 0.5 ? start : end;
        edgeView.z += linewidth * clip.w / (resolution.y * projectionMatrix[1][1]);
        vec4 lifted = projectionMatrix * edgeView;
        clip.z = max(-clip.w, lifted.z / max(lifted.w, 1e-6) * clip.w);
        gl_Position = clip;
      `);
      this.overlayLineMaterials.add(material);
      const overlay = new LineSegments2(geometry, material);
      overlay.renderOrder = renderOrder;
      overlay.raycast = () => {};
      group.add(overlay);
    };

    addLine(this.highlightColor, selected ? 9 : 5, selected ? 0.5 : 0.3, selected ? 5 : 6);
    addLine(this.edgeColor(), selected ? 1.7 : 1.4, 1, 7);
  }

  private clearGroup(group: THREE.Group): void {
    for (const child of [...group.children]) {
      group.remove(child);
      if (child instanceof THREE.Sprite) {
        child.material.map?.dispose();
        child.material.dispose();
      } else if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Points) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((material) => material.dispose());
        } else {
          if (child.material instanceof LineMaterial) {
            this.overlayLineMaterials.delete(child.material);
          }
          child.material.dispose();
        }
      }
    }
  }

  private addEnvironment(): void {
    this.clearEnvironment();

    const day = this.theme === "day";
    this.environment.add(
      new THREE.HemisphereLight(
        day ? 0xffffff : 0xa5a396,
        day ? 0xf0efe8 : 0x1a1a17,
        day ? 1.25 : 1.05,
      ),
    );

    const key = new THREE.DirectionalLight(0xffffff, day ? 1.15 : 1.85);
    key.position.set(120, -90, 180);
    this.environment.add(key);

    const fill = new THREE.DirectionalLight(
      day ? 0xffffff : 0xb9b6a8,
      day ? 0.55 : 0.55,
    );
    fill.position.set(-140, 120, 40);
    this.environment.add(fill);

    // The optional world guides have their own layer and never enter model picking.
  }

  private clearEnvironment(): void {
    for (const child of [...this.environment.children]) {
      this.environment.remove(child);
      if (
        child instanceof THREE.GridHelper ||
        child instanceof THREE.AxesHelper ||
        child instanceof THREE.LineSegments ||
        child instanceof THREE.Mesh
      ) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((material) => material.dispose());
        } else {
          child.material.dispose();
        }
      }
    }
  }

  setBodyAppearances(appearances: ReadonlyMap<string, BodyAppearance>, previewToolId?: string): void {
    this.previewToolId = previewToolId;
    this.bodyAppearances = appearances;
    this.rebuildSection();
    this.applyBodyTheme();
    this.dirty = true;
  }

  private applyBodyTheme(): void {
    for (const child of this.body.children) {
      if (child instanceof THREE.Mesh) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const [i, material] of materials.entries()) {
          if (!(material instanceof THREE.MeshStandardMaterial)) continue;
          const range = this.mesh?.bodyRanges?.[i];
          const look = range && this.bodyAppearances.get(range.id);
          material.color.set(look?.color ?? this.bodyColor());
          material.roughness = look?.finish === "gloss" ? 0.22 : look?.finish === "satin" ? 0.53 : 0.94;
          material.metalness = look?.material === "metal" ? 0.55 : 0;
          const dim = this.dimmed || (this.previewToolId !== undefined && range?.id === this.previewToolId);
          material.transparent = dim;
          material.opacity = dim ? 0.32 : 1;
          material.depthWrite = !dim;
          material.needsUpdate = true;
        }
      } else if (child instanceof THREE.LineSegments) {
        const material = child.material;
        if (material instanceof THREE.LineBasicMaterial) {
          material.color.setHex(this.edgeColor());
          material.transparent = this.dimmed;
          material.opacity = this.dimmed ? 0.4 : 1;
          material.needsUpdate = true;
        }
      }
    }
  }

  private background(): number {
    return this.theme === "day" ? 0xffffff : 0x151617;
  }

  private bodyColor(): number {
    return this.theme === "day" ? 0xf5f2e8 : 0x77756b;
  }

  private edgeColor(): number {
    return this.theme === "day" ? 0x121314 : 0xf6f7f8;
  }

  private rebuildSketchOverlay(): void {
    this.clearSketchOverlay();
    const overlay = this.sketchOverlay;
    this.setAngleHandle(overlay?.revolveEnd?.handle ?? null);
    this.profileMeshes = [];
    for (const sketch of this.visibleSketches) this.drawSketchOverlay(sketch);
    if (overlay) this.drawSketchOverlay(overlay);
  }

  private drawSketchOverlay(overlay: SketchOverlayData): void {
    const highlighter = this.highlightColor;
    const ink = this.theme === "day" ? "#121314" : "#f6f7f8";
    const dim = this.theme === "day" ? "#47494b" : "#bfc3c6";
    const resolution = new THREE.Vector2(
      Math.max(1, this.canvas.clientWidth),
      Math.max(1, this.canvas.clientHeight),
    );
    const frameMatrix = overlay.frame
      ? new THREE.Matrix4()
          .makeBasis(
            new THREE.Vector3(...overlay.frame.xAxis),
            new THREE.Vector3(...overlay.frame.yAxis),
            new THREE.Vector3(...overlay.frame.normal),
          )
          .setPosition(new THREE.Vector3(...overlay.frame.origin))
      : null;
    const frameGeometry = <T extends THREE.BufferGeometry>(geometry: T): T => {
      if (frameMatrix) geometry.applyMatrix4(frameMatrix);
      return geometry;
    };

    const lineMaterial = (
      color: string,
      width: number,
      opacity: number,
      dashed = false,
    ): LineMaterial => {
      const material = new LineMaterial({
        color,
        linewidth: width,
        transparent: true,
        opacity,
        // The sketch is real geometry on its plane: keep it behind the body
        // when it is, and let a small depth bias win against the coincident
        // face it was drawn on. Line2 renders triangle quads, so the offset
        // works despite the name.
        depthTest: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        dashed,
        dashSize: 3,
        gapSize: 2,
        resolution,
      });
      this.sketchLineMaterials.add(material);
      return material;
    };

    if (overlay.planeQuad) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      const visit = (
        points: ReadonlyArray<readonly [number, number]>,
      ): void => {
        for (const [x, y] of points) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      };
      for (const fill of overlay.fills ?? []) {
        visit(fill.outer);
        for (const hole of fill.holes ?? []) visit(hole);
      }
      for (const curve of overlay.curves) visit(curve.points);
      for (const point of overlay.points) visit([point.position]);
      if (Number.isFinite(minX)) {
        const pad = Math.max(6, Math.max(maxX - minX, maxY - minY) * 0.08);
        minX -= pad;
        minY -= pad;
        maxX += pad;
        maxY += pad;
        const corners: Array<[number, number]> = [
          [minX, minY],
          [maxX, minY],
          [maxX, maxY],
          [minX, maxY],
        ];
        const shape = new THREE.Shape(
          corners.map(([x, y]) => new THREE.Vector2(x, y)),
        );
        const fillMesh = new THREE.Mesh(
          frameGeometry(new THREE.ShapeGeometry(shape)),
          new THREE.MeshBasicMaterial({
            color: highlighter,
            transparent: true,
            opacity: 0.055,
            depthTest: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
            side: THREE.DoubleSide,
          }),
        );
        fillMesh.renderOrder = 18;
        fillMesh.raycast = () => {};
        this.sketch.add(fillMesh);

        const outlineGeometry = new LineGeometry();
        outlineGeometry.setPositions(
          [...corners, corners[0]!].flatMap(([x, y]) => [x, y, 0]),
        );
        frameGeometry(outlineGeometry);
        const outlineMaterial = lineMaterial(dim, 1, 0.4, true);
        const outline = new Line2(outlineGeometry, outlineMaterial);
        outline.computeLineDistances();
        outline.renderOrder = 18;
        this.sketch.add(outline);
      }
    }

    for (const fill of overlay.fills ?? []) {
      const ring = (
        points: ReadonlyArray<readonly [number, number]>,
      ): THREE.Vector2[] => {
        const out = points.map(([x, y]) => new THREE.Vector2(x, y));
        if (out.length > 1) {
          const first = out[0]!;
          const last = out[out.length - 1]!;
          if (first.distanceTo(last) < 1e-9) out.pop();
        }
        return out;
      };
      const outer = ring(fill.outer);
      if (outer.length < 3) continue;
      const shape = new THREE.Shape(outer);
      for (const hole of fill.holes ?? []) {
        const loop = ring(hole);
        if (loop.length >= 3) shape.holes.push(new THREE.Path(loop));
      }
      const geometry = frameGeometry(new THREE.ShapeGeometry(shape));
      const washed = fill.selected === false;
      const opacity = washed
        ? fill.hover
          ? 0.15
          : fill.kind === "void"
            ? 0.035
            : 0.08
        : 0.18;
      const material = new THREE.MeshBasicMaterial({
        color: highlighter,
        transparent: true,
        opacity,
        depthTest: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geometry, material);
      if (overlay.sketchId && fill.regionId) {
        const pick: BodyPick = { kind: "profile", sketchId: overlay.sketchId, regionId: fill.regionId,
          id: JSON.stringify([overlay.sketchId, fill.regionId]) };
        mesh.userData.profile = pick;
        mesh.userData.selected = Boolean(fill.selected);
        material.opacity = fill.selected ? 0.18 : this.hoverPick?.id === pick.id ? 0.13 : 0.018;
        this.profileMeshes.push(mesh);
      }
      mesh.renderOrder = 19;
      this.sketch.add(mesh);
    }

    if (overlay.axis) {
      let extent = 0;
      const visit = (
        points: ReadonlyArray<readonly [number, number]>,
      ): void => {
        for (const [x, y] of points) {
          extent = Math.max(extent, Math.abs(x), Math.abs(y));
        }
      };
      for (const fill of overlay.fills ?? []) {
        visit(fill.outer);
        for (const hole of fill.holes ?? []) visit(hole);
      }
      for (const curve of overlay.curves) visit(curve.points);
      for (const point of overlay.points) visit([point.position]);
      const span = Math.max(30, extent * 1.15) * 1.6;
      const [ax, ay] = overlay.axis.at;
      const [dx, dy] = overlay.axis.direction;
      const length = Math.hypot(dx, dy) || 1;
      const from: [number, number] = [
        ax - (dx / length) * span,
        ay - (dy / length) * span,
      ];
      const to: [number, number] = [
        ax + (dx / length) * span,
        ay + (dy / length) * span,
      ];
      const positions = [from[0], from[1], 0, to[0], to[1], 0];
      const makeAxisLine = (
        material: LineMaterial,
        order: number,
      ): void => {
        const geometry = new LineGeometry();
        geometry.setPositions(positions);
        frameGeometry(geometry);
        const line = new Line2(geometry, material);
        if (material.dashed) line.computeLineDistances();
        line.renderOrder = order;
        this.sketch.add(line);
      };
      makeAxisLine(lineMaterial(highlighter, 8, 0.38), 22);
      makeAxisLine(lineMaterial(ink, 1.7, 0.95, true), 22);
    }

    if (overlay.revolveEnd) {
      const addWorldLine = (
        points: ReadonlyArray<readonly [number, number, number]>,
        width: number,
        opacity: number,
        inkWidth: number,
        inkOpacity: number,
      ): void => {
        if (points.length < 2) return;
        const positions = points.flatMap(([x, y, z]) => [x, y, z]);
        const make = (material: LineMaterial, order: number): void => {
          const geometry = new LineGeometry();
          geometry.setPositions(positions);
          const line = new Line2(geometry, material);
          if (material.dashed) line.computeLineDistances();
          line.renderOrder = order;
          this.sketch.add(line);
        };
        make(lineMaterial(highlighter, width, opacity), 23);
        make(lineMaterial(ink, inkWidth, inkOpacity, true), 24);
      };
      for (const loop of overlay.revolveEnd.loops) {
        addWorldLine(loop, 5, 0.16, 1.1, 0.5);
      }
      addWorldLine(overlay.revolveEnd.arc, 8, 0.3, 1.4, 0.8);
    }

    for (const curve of overlay.curves) {
      if (curve.points.length < 2) continue;
      const positions = curve.points.flatMap(([x, y]) => [x, y, 0]);
      const makeLine = (material: LineMaterial, order: number): Line2 => {
        const geometry = new LineGeometry();
        geometry.setPositions(positions);
        frameGeometry(geometry);
        const line = new Line2(geometry, material);
        if (material.dashed) line.computeLineDistances();
        line.renderOrder = order;
        this.sketch.add(line);
        return line;
      };
      if (curve.candidate) {
        // An axis candidate reads as a selected line: wider highlighter block
        // under the ink, so a construction line and an axis stand out alike.
        // The hovered candidate gets a stronger wash.
        makeLine(
          lineMaterial(
            highlighter,
            curve.hover ? 15 : 11,
            curve.hover ? 0.7 : 0.5,
          ),
          20,
        );
        makeLine(lineMaterial(ink, curve.hover ? 2.2 : 1.8, 0.95), 21);
      } else if (curve.reference) {
        makeLine(lineMaterial(dim, 1, 0.55, true), 20);
      } else if (overlay.sketchId) {
        makeLine(lineMaterial(ink, 1.2, curve.construction ? 0.42 : 0.75, curve.construction), 20);
      } else if (curve.construction) {
        makeLine(lineMaterial(dim, 1.2, 0.85, true), 20);
      } else {
        // The highlighter is the mark; the ink centerline is what makes it
        // readable over the solid. Never rely on linewidth alone.
        makeLine(lineMaterial(highlighter, 8, 0.42), 20);
        makeLine(lineMaterial(ink, 1.6, 0.95), 21);
      }
    }

    if (overlay.points.length > 0) {
      const positions = new Float32Array(overlay.points.length * 3);
      overlay.points.forEach((point, index) => {
        positions[index * 3] = point.position[0];
        positions[index * 3 + 1] = point.position[1];
        positions[index * 3 + 2] = 0;
      });
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.translate(0, 0, 0.05);
      frameGeometry(geometry);
      const material = new THREE.PointsMaterial({
        color: ink,
        size: 3.5,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.95,
        // GL_POINTS ignores polygon offset; the positions are nudged along the
        // plane normal below instead.
        depthTest: true,
        depthWrite: false,
      });
      const points = new THREE.Points(geometry, material);
      points.renderOrder = 22;
      this.sketch.add(points);
    }
  }

  private clearSketchOverlay(): void {
    for (const child of [...this.sketch.children]) {
      this.sketch.remove(child);
      const disposable = child as unknown as {
        geometry?: { dispose: () => void };
        material?: { dispose: () => void } | Array<{ dispose: () => void }>;
      };
      disposable.geometry?.dispose();
      if (Array.isArray(disposable.material)) {
        disposable.material.forEach((material) => material.dispose());
      } else {
        disposable.material?.dispose();
      }
    }
    for (const material of this.sketchLineMaterials) material.dispose();
    this.sketchLineMaterials.clear();
  }

  private clearBody(): void {
    for (const child of [...this.body.children]) {
      this.body.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Points) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((material) => material.dispose());
        } else {
          child.material.dispose();
        }
      }
    }
    this.mesh = null;
    this.rebuildSection();
    this.solid = null;
    this.edges = null;
    this.diff = null;
    this.clearGroup(this.diffGroup);
    this.offsetHint = null;
    this.clearGroup(this.offsetHintGroup);
    this.canvas.dataset.offsetHintSegments = "";
    this.canvas.dataset.offsetHintArrows = "";
    this.hoverPick = null;
    this.selectedPick = null;
    this.edgePicks = [];
    this.pickCandidates = [];
    this.pickCandidateIndex = 0;
    this.canvas.dataset.hoverKind = "";
    this.canvas.dataset.hoverId = "";
    this.canvas.dataset.hoverEdgeLength = "";
    this.canvas.dataset.hoverEdgeRef = "";
    this.canvas.dataset.pickedFace = "";
    this.clearGroup(this.hoverGroup);
    this.clearGroup(this.selectionGroup);
    this.clearGroup(this.edgeSelectionGroup);
    this.clearGroup(this.faceSelectionGroup);
    this.clearGroup(this.featureGroup);
    this.canvas.dataset.featureHighlight = "";
    this.canvas.dataset.featureFaces = "0";
    this.canvas.dataset.featureTriangles = "0";
  }

  // Wheel dolly updates the camera inside the DOM event. By the next frame
  // OrbitControls can already be settled, so its change must invalidate the view.
  private onCameraChange = (): void => {
    this.dirty = true;
  };

  /**
   * Render on demand instead of at a constant 60 fps: OrbitControls with
   * damping tells us when the camera moved, and mesh/resize changes set
   * `dirty`. A static part costs nothing between interactions.
   */
  private startLoop(): void {
    this.renderer.setAnimationLoop(() => {
      if (this.transition) {
        const {from,to,start} = this.transition;
        const t = Math.min(1,(performance.now()-start)/200);
        this.orient(from.clone().slerp(to,t*t*(3-2*t)));
        if (t === 1) this.transition = null;
      }
      const moved = this.controls.update();
      if (!moved && !this.dirty) return;
      this.dirty = false;
      // Publish the settled camera for tests: orbit damping moves it for a few
      // frames after the gesture, and a screen-space scan taken mid-drift can
      // miss an edge (or pick a different one) at the same pixel.
      this.canvas.dataset.camera = [
        ...this.camera.position.toArray(),
        ...this.controls.target.toArray(),
      ]
        .map((value) => value.toFixed(3))
        .join(",");
      this.canvas.dataset.cameraUp = this.camera.up
        .toArray()
        .map((value) => value.toFixed(3))
        .join(",");
      this.canvas.dataset.projection = this.camera instanceof THREE.OrthographicCamera ? "orthographic" : "perspective";
      this.canvas.dataset.visibleHeight = String(this.visibleHeight());
      this.canvas.dataset.bodyEdges = String(this.edges?.visible ?? false);
      if (this.publishedOrientation.angleTo(this.camera.quaternion)>1e-6) {
        this.publishedOrientation.copy(this.camera.quaternion);
        this.cameraListener?.(this.camera.quaternion.clone());
      }
      this.updateExtrudeHandleTip();
      this.updateAngleHandlePoints();
      this.renderer.render(this.scene, this.camera);
      this.projectedControls?.();
    });
  }

  capturePng(): Promise<Blob> {
    // WebGL may discard the drawing buffer after compositing. Capture in the
    // same task as the render, without keeping the buffer alive between frames.
    return new Promise((resolve, reject) => {
      this.renderer.render(this.scene, this.camera);
      this.canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("The browser could not save the model view."));
      }, "image/png");
    });
  }

  private resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    if (this.camera instanceof THREE.PerspectiveCamera) this.camera.aspect = width / height;
    else {
      this.camera.right = this.camera.top * width/height;
      this.camera.left = -this.camera.right;
    }
    this.camera.updateProjectionMatrix();
    for (const material of this.sketchLineMaterials) {
      material.resolution.set(width, height);
    }
    for (const material of this.overlayLineMaterials) {
      material.resolution.set(width, height);
    }
    this.dirty = true;
  }
}
