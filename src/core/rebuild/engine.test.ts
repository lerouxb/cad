import { withLayout, type SketchLayout } from "../sketch/layout";
import { describe, expect, it } from "vitest";
import { createDocument, createExtrudeFeature, createSketchFeature } from "../doc/create";
import {
  addChamferFeature,
  addDatumPlaneFeature,
  addFilletFeature,
  addOffsetFaceFeature,
  addRevolveFeature,
  addShellFeature,
  addSketchFeature,
  setDatumPlaneHidden,
  updateDatumPlaneFeature,
  updateExtrudeFeature,
  updateExtrudeHeight,
  updateExtrudeRegions,
  updatePrimarySketch,
} from "../doc/selectors";
import { migrateDoc } from "../doc/migrations";
import { datumDefinitionFrame, worldPlaneFrame } from "../doc/support";
import { faceRefKey } from "../doc/datum";
import { extrudeParams } from "../features/extrude";
import { addCircle, addPoint, addRectangle, emptySketch } from "../sketch/create";
import { createDemoModel } from "../sketch/demo";
import { sketchGeometry } from "../sketch/geometry";
import { regionsFromSketch } from "../sketch/loops";
import type { Doc, ExtrudeFeature, HoleFeature, SketchFeature } from "../doc/types";
import type { EdgeRef, TopoRef } from "../kernel/protocol";
import { initSolver, solveDrag, solveSketch, type SolveOutcome } from "../sketch/solver";
import { applyConstraint, applicableConstraints } from "../sketch/constraints";
import { applySolution } from "../sketch/geometry";
import type { Sketch } from "../sketch/types";
import { extractKernelFeatures, rebuildDocument } from "./engine";
import { canonicalJson, stableHash } from "./hash";
import { RebuildCache, type RebuildDeps } from "./types";

function solved(sketch: Sketch): SolveOutcome {
  const geometry = sketchGeometry(sketch);
  return {
    ok: true,
    status: "ok",
    dof: 0,
    points: geometry.points,
    radii: geometry.radii,
    conflicting: [],
  };
}

it("rebuilds the selected bolt-circle cut at its edited angles from solved source geometry", () => {
  const plate = createDocument(addRectangle(emptySketch(), [-25,-25], [25,25]), { height: 12 });
  const source = addCircle(emptySketch(), {point:[12,0]}, 1);
  const pattern: SketchLayout = {id:"holes",kind:"circular",source:[source.curves[0]!.id],center:"origin",count:4,angle:360,rotate:true};
  const holes = createSketchFeature(withLayout(source,pattern));
  const cut = {...createExtrudeFeature(holes.id),operation:"cut" as const,end:"throughAll" as const,
    regions:regionsFromSketch(holes.sketch).map(r=>r.id)};
  const deps=countingDeps().deps;
  for (const angle of [360,180]) {
    const feature = {...holes,sketch:withLayout(source,{...pattern,angle})};
    const built=rebuildDocument({...plate,features:[...plate.features,feature,cut]}, {}, deps);
    const last=extractKernelFeatures(built).at(-1);
    expect(last?.kind).toBe("extrude");
    if (last?.kind !== "extrude") throw new Error("Missing patterned cut");
    expect(last.params.regions).toHaveLength(4);
    const positions=last.params.regions.map(r=>r.outer.kind === "circle" ? r.outer.center.map(v=>Number(v.toFixed(5)) || 0) : []);
    expect(positions).toContainEqual(angle === 360 ? [0,-12] : [6,10.3923]);
  }
});

it("rebuilds a supported sketch through three ordered points, including loss and recovery", () => {
  const part = exampleDoc();
  const sketch = createSketchFeature(addPoint(addPoint(addPoint(emptySketch(), [0, 0]), [5, 0]), [2, 4]));
  const datums = sketch.sketch.points.map((p, index) => ({ type: "datumPoint" as const, id: "p" + index, name: "Point " + index,
    sketchId: sketch.id, pointId: p.id }));
  const plane = { type: "datum" as const, id: "plane", name: "Fixture plane", frame: worldPlaneFrame("XY"),
    definition: { kind: "threePoints" as const, pointIds: ["p0", "p1", "p2"] as [string, string, string] } };
  const supported = createSketchFeature(emptySketch(), { support: { kind: "datum", featureId: plane.id, label: plane.name, frame: plane.frame } });
  const doc = { ...part, features: [sketch, ...datums, plane, supported] };
  expect(migrateDoc(JSON.parse(JSON.stringify(doc)))?.features.map(f => f.id)).toEqual(doc.features.map(f => f.id));
  const run = (coords: [number, number][]) => {
    const source = { ...sketch, sketch: { ...sketch.sketch, points: sketch.sketch.points.map((p, i) => ({ ...p, x: coords[i]![0], y: coords[i]![1] })) } };
    return rebuildDocument({ ...doc, features: [source, ...datums, plane, supported] }, {}, countingDeps().deps).features;
  };
  const moved = run([[1, 2], [6, 2], [3, -2]]);
  expect(moved.at(-1)?.output).toMatchObject({ kind: "sketch", frame: { origin: [1,2,0], normal: [0,0,-1] } });
  expect(run([[0,0], [1,0], [1,0]]).at(-2)?.diagnostics[0]?.message).toContain("coincide");
  const invalid = run([[0,0], [1,0], [2,0]]);
  expect(invalid.at(-2)?.diagnostics[0]?.message).toContain("collinear");
  expect(invalid.at(-1)?.status).toBe("error");
});

it("resolves datum points on their sketch support and reports a removed source until reselected", () => {
  const part = exampleDoc();
  const sketch = createSketchFeature(addPoint(emptySketch(), [6, 8]), { support: { kind: "world", plane: "XZ" } });
  const point = { type: "datumPoint" as const, id: "p", name: "Pivot", sketchId: sketch.id, pointId: sketch.sketch.points[0]!.id };
  const build = (s: SketchFeature, pointId = point.pointId) => rebuildDocument(
    { ...part, features: [s, { ...point, pointId, hidden: true }] }, {}, countingDeps().deps).features.at(-1)!;
  expect(build(sketch).output).toEqual({ kind: "datumPoint", position: [6, 0, 8] });
  const replacement = { ...sketch, sketch: addPoint(emptySketch(), [3, 5]) };
  expect(build(replacement).diagnostics[0]?.message).toContain("removed");
  expect(build(replacement, replacement.sketch.points[0]!.id).output).toMatchObject({ position: [3, 0, 5] });
  expect(build({ ...sketch, suppressed: true }).output).toBeNull();
});

it("drives hole centres from upstream points and diagnoses lost or noncoplanar picks", () => {
  const part = exampleDoc();
  const left = createSketchFeature(addPoint(emptySketch(), [8, 4]));
  const right = createSketchFeature(addPoint(emptySketch(), [16, 4]));
  const hole: HoleFeature = { id: "drill", name: "Drill", type: "hole", size: "m3-tap", depth: 4, end: "blind",
    targetBodyId: "extrude", centres: [left, right].map(s => ({ sketchId: s.id, pointId: s.sketch.points[0]!.id })) };
  const build = (second: SketchFeature) => rebuildDocument({ ...part, features: [...part.features, left, second, hole] }, {}, countingDeps().deps).features.at(-1)!;
  const moved = { ...right, sketch: { ...right.sketch, points: right.sketch.points.map(p => ({ ...p, x: 18 })) } };
  expect(build(moved).output).toMatchObject({ kind: "hole", diameter: 2.5, centres: [{ frame: { origin: [8,4,0] } }, { frame: { origin: [18,4,0] } }] });
  expect(build({ ...right, support: { kind: "world", plane: "XZ" } }).diagnostics[0]?.message).toContain("same sketch plane");
  expect(build({ ...right, support: { kind: "datum", featureId: "lost-plane", label: "Mounting plane", frame: {
    origin: [0,0,0], normal: [0,0,1], xAxis: [1,0,0], yAxis: [0,1,0],
  } } }).diagnostics[0]?.message).toContain("Restore the sketch and its support");
  expect(build({ ...right, sketch: emptySketch() }).diagnostics[0]?.message).toContain("Centre 2 is missing");
});

it.each(["horizontal", "vertical"] as const)("moves holes with a %s point pair", async type => {
  await initSolver();
  const part = exampleDoc();
  const points = addPoint(addPoint(emptySketch(), [4,5]), [12,9]);
  const ids = points.points.map(p => p.id);
  expect(applicableConstraints(points, ids).map(a => a.type)).toContain(type);
  const aligned = applyConstraint(points, type, ids);
  expect(applyConstraint(aligned, type, [...ids].reverse())).toBe(aligned);
  const solution = solveSketch(aligned);
  expect(solution.dof).toBe(3);
  const dragged = solveDrag(applySolution(aligned, solution), { pointId: ids[0]!, x: 7, y: 13 })!;
  expect(dragged.ok).toBe(true);
  const sketch = createSketchFeature(applySolution(aligned, dragged));
  const hole: HoleFeature = { id:"mounts", name:"Mounts", type:"hole", targetBodyId:"extrude",
    size:"m3-clearance", end:"throughAll", depth:2, centres:ids.map(pointId => ({sketchId:sketch.id,pointId})) };
  const last = rebuildDocument({ ...part, features:[...part.features,sketch,hole] }, {}, { ...countingDeps().deps, solveSketch }).features.at(-1)!;
  expect(last.status).toBe("ok");
  if (last.output?.kind !== "hole") throw new Error("Missing holes");
  const coord = type === "horizontal" ? 1 : 0;
  for (const centre of last.output.centres) expect(centre.frame.origin[coord]).toBeCloseTo(type === "horizontal" ? 13 : 7, 4);
});

function countingDeps(): {
  calls: { solve: number; regions: number; extrude: number };
  deps: RebuildDeps;
} {
  const calls = { solve: 0, regions: 0, extrude: 0 };
  return {
    calls,
    deps: {
      solveSketch: (sketch) => {
        calls.solve += 1;
        return solved(sketch);
      },
      regionsFromSketch: (sketch) => {
        calls.regions += 1;
        return regionsFromSketch(sketch);
      },
      extrudeParams: (regions, height, options) => {
        calls.extrude += 1;
        return extrudeParams(regions, height, options);
      },
    },
  };
}

function exampleDoc() {
  return createDocument(createDemoModel().sketch, {
    id: "doc",
    sketchId: "sketch",
    extrudeId: "extrude",
    name: "Part",
    height: 12,
  });
}

describe("ordered rebuild", () => {
  it("evaluates sketch then extrude with diagnostics", () => {
    const { calls, deps } = countingDeps();
    const result = rebuildDocument(
      exampleDoc(),
      { generation: 7, cache: new RebuildCache() },
      deps,
    );

    expect(result.generation).toBe(7);
    expect(result.status).toBe("ok");
    expect(result.features.map((feature) => feature.type)).toEqual([
      "sketch",
      "extrude",
    ]);
    expect(result.features.every((feature) => feature.status === "ok")).toBe(true);
    expect(result.features.every((feature) => !feature.cached)).toBe(true);
    expect(result.sketch?.regions).toHaveLength(2);
    expect(result.params?.height).toBe(12);
    expect(calls).toEqual({ solve: 1, regions: 1, extrude: 1 });
  });

  it("re-evaluates only the extrude when its height changes", () => {
    const { calls, deps } = countingDeps();
    const cache = new RebuildCache();
    const doc = exampleDoc();
    rebuildDocument(doc, { cache }, deps);

    const taller = updateExtrudeHeight(doc, 30);
    const result = rebuildDocument(taller, { cache }, deps);

    expect(result.features[0]?.cached).toBe(true);
    expect(result.features[1]?.cached).toBe(false);
    for (const step of result.features) expect(step.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(result.params?.height).toBe(30);
    expect(calls).toEqual({ solve: 1, regions: 1, extrude: 2 });
  });

  it("resolves datum planes and keeps dependent sketches in sync", () => {
    const { deps } = countingDeps();
    const doc = exampleDoc();
    const reference = { kind: "world" as const, plane: "XY" as const };
    const first = addDatumPlaneFeature(
      doc,
      { kind: "offset", base: reference, distance: 10 },
      datumDefinitionFrame({ kind: "offset", base: reference, distance: 10 })!,
      { name: "Plane 1" },
    );
    const support = {
      kind: "datum" as const,
      featureId: first.feature.id,
      label: first.feature.name,
      frame: first.feature.frame,
    };
    const withSketch = addSketchFeature(first.doc, { support });
    const cache = new RebuildCache();
    const result = rebuildDocument(withSketch.doc, { cache }, deps);
    const datum = result.features.find((feature) => feature.type === "datum");
    const sketch = result.features
      .filter((feature) => feature.type === "sketch")
      .at(-1);
    expect(datum?.status).toBe("ok");
    expect(datum?.output?.kind).toBe("datum");
    if (datum?.output?.kind === "datum") {
      expect(datum.output.frame.origin).toEqual([0, 0, 10]);
    }
    expect(sketch?.status).toBe("ok");
    expect(sketch?.output?.kind).toBe("sketch");
    if (sketch?.output?.kind === "sketch") {
      expect(sketch.output.frame?.origin).toEqual([0, 0, 10]);
    }

    const moved = updateDatumPlaneFeature(withSketch.doc, first.feature.id, (feature) => ({
      ...feature,
      definition: { kind: "offset", base: reference, distance: 20 },
      frame: datumDefinitionFrame({ kind: "offset", base: reference, distance: 20 })!,
    }));
    const movedResult = rebuildDocument(moved, { cache }, deps);
    const movedSketch = movedResult.features
      .filter((feature) => feature.type === "sketch")
      .at(-1);
    expect(movedSketch?.output?.kind).toBe("sketch");
    if (movedSketch?.output?.kind === "sketch") {
      expect(movedSketch.output.frame?.origin).toEqual([0, 0, 20]);
    }
  });

  it("rebuilds PCB outline links as exact lines, arcs and circles and repairs a lost source", async () => {
    await initSolver();
    const source = createSketchFeature({
      points: [{ id: "p", x: 0, y: 0 }, { id: "a", x: 5, y: 0 }, { id: "b", x: 0, y: 5 }],
      curves: [{ id: "arc", type: "arc", start: "a", end: "b", center: "p" },
        { id: "line", type: "line", a: "a", b: "b", construction: true },
        { id: "circle", type: "circle", center: "p", radius: 2 }],
      constraints: [],
    });
    const target = { ...createSketchFeature(emptySketch()), curveLinks: source.sketch.curves.map(c =>
      ({ id: `link-${c.id}`, sketchId: source.id, curveId: c.id, label: c.id, curveType: c.type })) };
    const doc = { ...exampleDoc(), features: [source, target] };
    const reopened = migrateDoc(JSON.parse(JSON.stringify(doc)))!;
    const result = rebuildDocument(reopened);
    const refs = result.sketchById.get(target.id)?.sketch.references;
    expect(refs?.arcs).toMatchObject([{ id: "link-arc", center: "link-arc-p0" }]);
    expect(refs?.lines.find(l => l.id === "link-line")?.construction).toBe(true);
    expect(refs?.circles).toMatchObject([{ id: "link-circle", radius: 2 }]);
    const moved = { ...source, sketch: { ...source.sketch, points: source.sketch.points.map(p => ({ ...p, x: p.x + 3 })) } };
    expect(rebuildDocument({ ...doc, features: [moved, target] }).sketchById.get(target.id)?.sketch.references?.points
      .find(p => p.id === "link-arc-p0")?.x).toBeCloseTo(3);
    const replacement = { ...moved, sketch: { ...moved.sketch, curves: moved.sketch.curves.map(c =>
      c.type === "arc" ? { ...c, id: "new-arc" } : c) } };
    expect(rebuildDocument({ ...doc, features: [replacement, target] }).features[1]?.status).toBe("error");
    const repaired = { ...target, curveLinks: target.curveLinks.map(l => l.curveType === "arc" ? { ...l, curveId: "new-arc" } : l) };
    expect(rebuildDocument({ ...doc, features: [replacement, repaired] }).sketchById.get(target.id)?.sketch.references?.arcs?.[0]?.id).toBe("link-arc");
  });

  it("offsets a profile plane with its supporting sketch and reports a lost region", () => {
    const { deps } = countingDeps();
    const world = { kind: "world" as const, plane: "XY" as const };
    const definition = { kind: "offset" as const, base: world, distance: 5 };
    const support = addDatumPlaneFeature(exampleDoc(), definition, datumDefinitionFrame(definition)!);
    const outline = addSketchFeature(support.doc, { sketch: addCircle(emptySketch(), { point: [0, 0] }, 8),
      support: { kind: "datum", featureId: support.feature.id, frame: support.feature.frame, label: support.feature.name } });
    const base = { kind: "profile" as const, featureId: outline.feature.id,
      regionId: regionsFromSketch(outline.feature.sketch)[0]!.id, label: outline.feature.name, frame: support.feature.frame };
    const offset = { kind: "offset" as const, base, distance: -2.5 };
    const plane = addDatumPlaneFeature(outline.doc, offset, datumDefinitionFrame(offset)!);
    const restored = migrateDoc(JSON.parse(JSON.stringify(plane.doc)))!;
    const moved = updateDatumPlaneFeature(restored, support.feature.id, step => ({ ...step,
      definition: { ...definition, distance: 10 } }));
    const result = rebuildDocument(moved, {}, deps).features.find(step => step.featureId === plane.feature.id);
    expect(result?.output).toMatchObject({ kind: "datum", frame: { origin: [0, 0, 7.5] } });
    const lost = updateDatumPlaneFeature(moved, plane.feature.id, step => ({ ...step,
      definition: { ...offset, base: { ...base, regionId: "removed-region" } } }));
    expect(rebuildDocument(lost, {}, deps).features.find(step => step.featureId === plane.feature.id)?.status).toBe("error");
  });

  it("marks a lost face support without masking it with the rebuild cache", () => {
    const { deps } = countingDeps();
    const doc = exampleDoc();
    const frame = {
      origin: [30, 20, 12] as [number, number, number],
      normal: [0, 0, 1] as [number, number, number],
      xAxis: [1, 0, 0] as [number, number, number],
      yAxis: [0, 1, 0] as [number, number, number],
    };
    const ref = {
      source: "extrude",
      kind: "face" as const,
      role: "extrude:top",
      hint: {
        entityType: "face" as const,
        normal: [0, 0, 1] as [number, number, number],
        centroid: [30, 20, 12] as [number, number, number],
      },
    };
    const withSketch = addSketchFeature(doc, {
      support: { kind: "face", ref, frame },
    });
    const cache = new RebuildCache();
    const healthy = rebuildDocument(withSketch.doc, { cache }, deps);
    expect(healthy.features.at(-1)?.status).toBe("ok");

    const lost = rebuildDocument(
      withSketch.doc,
      { cache, lostFaceRefs: new Set([faceRefKey(ref)]) },
      deps,
    );
    const lostSketch = lost.features.at(-1);
    expect(lostSketch?.status).toBe("error");
    expect(lostSketch?.cached).toBe(false);
    expect(lostSketch?.diagnostics.some((d) => d.code === "support-lost")).toBe(
      true,
    );
    expect(lostSketch?.output?.kind).toBe("sketch");
    if (lostSketch?.output?.kind === "sketch") {
      expect(lostSketch.output.frame).toEqual(frame);
    }

    const recovered = rebuildDocument(withSketch.doc, { cache }, deps);
    expect(recovered.features.at(-1)?.status).toBe("ok");
  });

  it("reuses geometry when visibility, body name or appearance changes", () => {
    const { deps } = countingDeps();
    const doc = exampleDoc();
    const cache = new RebuildCache();
    rebuildDocument(doc, { cache }, deps);
    const hidden = doc.features.map(f => {
      if (f.type === "sketch") return { ...f, hidden: true };
      if (f.type !== "extrude" && f.type !== "revolve") return f;
      return { ...f, bodyHidden:true, bodyName:"Housing", appearance:{color:"#aa6644", material:"metal", finish:"satin"} as const };
    });
    const result = rebuildDocument({ ...doc, features: hidden }, { cache }, deps);
    expect(result.features.every(f => f.cached)).toBe(true);
  });

  it("keeps the datum cache when only visibility changes", () => {
    const { deps } = countingDeps();
    const doc = exampleDoc();
    const reference = { kind: "world" as const, plane: "XY" as const };
    const definition = {
      kind: "offset" as const,
      base: reference,
      distance: 10,
    };
    const added = addDatumPlaneFeature(
      doc,
      definition,
      datumDefinitionFrame(definition)!,
      { id: "plane-1", name: "Plane 1" },
    );
    const cache = new RebuildCache();
    rebuildDocument(added.doc, { cache }, deps);
    const hidden = setDatumPlaneHidden(added.doc, "plane-1", true);
    const result = rebuildDocument(hidden, { cache }, deps);
    const datum = result.features.find(
      (feature) => feature.featureId === "plane-1",
    );
    expect(datum?.cached).toBe(true);
  });

  it("rejects a midplane between non-parallel supports", () => {
    const { deps } = countingDeps();
    const doc = exampleDoc();
    const a = { kind: "world" as const, plane: "XY" as const };
    const b = { kind: "world" as const, plane: "XZ" as const };
    const frame = datumDefinitionFrame({ kind: "midplane", a, b });
    expect(frame).toBeNull();
    const baseFrame = datumDefinitionFrame({ kind: "offset", base: a, distance: 0 })!;
    const added = addDatumPlaneFeature(
      doc,
      { kind: "midplane", a, b },
      baseFrame,
      { name: "Midplane" },
    );
    const result = rebuildDocument(added.doc, { cache: new RebuildCache() }, deps);
    const datum = result.features.find((feature) => feature.type === "datum");
    expect(datum?.status).toBe("error");
    expect(datum?.diagnostics.some((d) => d.code === "midplane-not-parallel")).toBe(
      true,
    );
  });

  it("invalidates the extrude when the upstream sketch changes", () => {
    const { calls, deps } = countingDeps();
    const cache = new RebuildCache();
    const doc = exampleDoc();
    rebuildDocument(doc, { cache }, deps);

    const sketch = doc.features[0];
    if (sketch?.type !== "sketch") throw new Error("Expected a sketch");
    const edited = updatePrimarySketch(
      doc,
      addCircle(sketch.sketch, { point: [45, 20] }, 5),
    );
    const result = rebuildDocument(edited, { cache }, deps);

    expect(result.features[0]?.cached).toBe(false);
    expect(result.features[1]?.cached).toBe(false);
    expect(result.sketch?.regions).toHaveLength(3);
    expect(calls).toEqual({ solve: 2, regions: 2, extrude: 2 });
  });

  it("uses the editor's solved outcome instead of solving again", () => {
    const { calls, deps } = countingDeps();
    const doc = exampleDoc();
    const sketch = doc.features[0];
    if (sketch?.type !== "sketch") throw new Error("Expected a sketch");
    const outcomes = new Map([["sketch", solved(sketch.sketch)]]);

    const result = rebuildDocument(doc, { sketchOutcomes: outcomes }, deps);
    expect(result.status).toBe("ok");
    expect(calls.solve).toBe(0);
    expect(calls.regions).toBe(1);
  });

  it("skips downstream features when the sketch fails and caches the error", () => {
    const deps: RebuildDeps = {
      solveSketch: () => ({
        ok: false,
        status: "inconsistent",
        dof: 0,
        points: {},
        radii: {},
        conflicting: ["c1"],
        message: "Constraints conflict.",
      }),
      regionsFromSketch,
      extrudeParams,
    };
    const cache = new RebuildCache();
    const first = rebuildDocument(exampleDoc(), { cache }, deps);
    const second = rebuildDocument(exampleDoc(), { cache }, deps);

    expect(first.status).toBe("error");
    expect(first.features[0]?.status).toBe("error");
    expect(first.features[1]?.status).toBe("skipped");
    expect(first.params).toBeNull();
    expect(first.features[0]?.diagnostics.map((d) => d.code)).toContain(
      "solve-inconsistent",
    );
    expect(second.features[0]?.cached).toBe(true);
    expect(second.features[1]?.cached).toBe(true);
  });

  it("reports an empty sketch and the extrude that cannot use it", () => {
    const result = rebuildDocument(
      createDocument(emptySketch(), { height: 12 }),
      {},
      countingDeps().deps,
    );
    expect(result.status).toBe("error");
    expect(result.features[0]?.status).toBe("ok");
    expect(result.features[0]?.diagnostics[0]?.code).toBe("empty-profile");
    expect(result.features[1]?.status).toBe("error");
    expect(result.features[1]?.diagnostics[0]?.code).toBe("no-region");
  });

  it("warns about a stale region selection and falls back to material", () => {
    const doc = updateExtrudeRegions(exampleDoc(), ["missing-region"]);
    const result = rebuildDocument(doc, {}, countingDeps().deps);
    const extrude = result.features[1]!;
    expect(result.status).toBe("ok");
    expect(extrude.output?.kind).toBe("extrude");
    if (extrude.output?.kind !== "extrude") throw new Error("Expected extrude");
    expect(extrude.output.auto).toBe(true);
    expect(extrude.diagnostics[0]?.code).toBe("stale-regions");
  });

  it("errors on an invalid height", () => {
    const zero = rebuildDocument(
      updateExtrudeHeight(exampleDoc(), 0),
      {},
      countingDeps().deps,
    );
    expect(zero.status).toBe("error");
    expect(zero.features[1]?.diagnostics[0]?.code).toBe("invalid-height");
  });

  it("evaluates a second sketch and a cut extrude in order", () => {
    const doc = exampleDoc();
    const sketch1 = doc.features[0]!;
    const extrude1 = doc.features[1]!;
    if (sketch1.type !== "sketch" || extrude1.type !== "extrude") {
      throw new Error("Expected the example sketch/extrude");
    }
    const sketch2: SketchFeature = {
      id: "sketch-2",
      type: "sketch",
      name: "Sketch 2",
      support: { kind: "world", plane: "XY" },
      sketch: addCircle(emptySketch(), { point: [30, 20] }, 8),
    };
    const extrude2: ExtrudeFeature = {
      ...extrude1,
      id: "extrude-2",
      name: "Cut 1",
      sketchId: "sketch-2",
      operation: "cut",
      regions: [],
    };
    const twoFeatureDoc = {
      ...doc,
      features: [sketch1, extrude1, sketch2, extrude2],
    };

    const { calls, deps } = countingDeps();
    const result = rebuildDocument(twoFeatureDoc, {}, deps);

    expect(result.status).toBe("ok");
    expect(result.features).toHaveLength(4);
    expect(result.features.every((feature) => feature.status === "ok")).toBe(true);
    expect(result.sketchById.size).toBe(2);
    expect(result.sketchById.get("sketch")?.regions).toHaveLength(2);
    expect(result.sketchById.get("sketch-2")?.regions).toHaveLength(1);
    expect(result.sketch?.sketch.curves.length).toBeGreaterThan(0);
    const kernelFeatures = extractKernelFeatures(result);
    expect(
      kernelFeatures.map((feature) =>
        feature.kind === "extrude" ? feature.operation : feature.kind,
      ),
    ).toEqual(["new", "cut"]);
    const second = kernelFeatures[1];
    expect(second?.kind === "extrude" ? second.params.regions[0]?.outer.kind : null).toBe(
      "circle",
    );
    expect(calls).toEqual({ solve: 2, regions: 2, extrude: 2 });
  });

  it("skips suppressed features and their dependants", () => {
    const { deps } = countingDeps();
    const suppressedExtrude = updateExtrudeFeature(
      exampleDoc(),
      "extrude",
      (feature) => ({ ...feature, suppressed: true }),
    );
    const extruded = rebuildDocument(suppressedExtrude, {}, deps);
    expect(extruded.status).toBe("ok");
    expect(extruded.features[1]?.status).toBe("skipped");
    expect(extruded.features[1]?.diagnostics[0]?.code).toBe("suppressed");
    expect(extruded.params).toBeNull();

    const doc = exampleDoc();
    const first = doc.features[0]!;
    if (first.type !== "sketch") throw new Error("Expected a sketch");
    const withSuppressedSketch = {
      ...doc,
      features: [{ ...first, suppressed: true }, doc.features[1]!],
    };
    const skipped = rebuildDocument(withSuppressedSketch, {}, deps);
    expect(skipped.features[0]?.status).toBe("skipped");
    expect(skipped.features[1]?.status).toBe("skipped");
    expect(skipped.sketchById.size).toBe(0);
  });

  it("passes symmetric and through-all end conditions to the kernel", () => {
    const { deps } = countingDeps();
    const symmetric = rebuildDocument(
      updateExtrudeFeature(exampleDoc(), "extrude", (feature) => ({
        ...feature,
        symmetric: true,
      })),
      {},
      deps,
    );
    expect(symmetric.params?.symmetric).toBe(true);

    const throughAll = updateExtrudeFeature(
      exampleDoc(),
      "extrude",
      (feature) => ({ ...feature, operation: "cut", end: "throughAll" }),
    );
    const cut = rebuildDocument(throughAll, {}, deps);
    expect(cut.status).toBe("ok");
    expect(cut.params?.end).toBe("throughAll");

    const invalid = rebuildDocument(
      updateExtrudeFeature(exampleDoc(), "extrude", (feature) => ({
        ...feature,
        end: "throughAll",
      })),
      {},
      deps,
    );
    expect(invalid.status).toBe("error");
    expect(invalid.features[1]?.diagnostics[0]?.code).toBe(
      "through-all-needs-cut",
    );
  });

  it("reports an extrude whose source sketch is missing", () => {
    const doc = exampleDoc();
    const isolated = {
      ...doc,
      features: doc.features.filter((feature) => feature.type === "extrude"),
    };
    const result = rebuildDocument(isolated, {}, countingDeps().deps);
    expect(result.status).toBe("error");
    expect(result.features[0]?.diagnostics[0]?.code).toBe("missing-sketch");
  });

  it("evaluates a fillet after its body and extracts it in order", () => {
    const doc = exampleDoc();
    const added = addFilletFeature(doc, [edgeRef("extrude")], 2);
    const result = rebuildDocument(added.doc, {}, countingDeps().deps);

    expect(result.status).toBe("ok");
    expect(result.features.map((feature) => feature.type)).toEqual([
      "sketch",
      "extrude",
      "fillet",
    ]);
    expect(result.features[2]?.output?.kind).toBe("fillet");
    const kernel = extractKernelFeatures(result);
    expect(kernel.map((feature) => feature.kind)).toEqual(["extrude", "fillet"]);
    expect(kernel[1]?.kind === "fillet" ? kernel[1].radius : null).toBe(2);
  });

  it("makes fillet failures visible instead of silently skipping them", () => {
    const doc = exampleDoc();
    const noBody = rebuildDocument(
      { ...doc, features: [doc.features[0]!, ...addFilletFeature(doc, [edgeRef("extrude")], 2).doc.features.slice(2)] },
      {},
      countingDeps().deps,
    );
    expect(noBody.features[1]?.status).toBe("error");
    expect(noBody.features[1]?.diagnostics[0]?.code).toBe("nothing-to-fillet");

    const badRadius = addFilletFeature(doc, [edgeRef("extrude")], 0);
    expect(
      rebuildDocument(badRadius.doc, {}, countingDeps().deps).features[2]
        ?.diagnostics[0]?.code,
    ).toBe("invalid-radius");

    const lost = addFilletFeature(doc, [edgeRef("missing")], 2);
    expect(
      rebuildDocument(lost.doc, {}, countingDeps().deps).features[2]
        ?.diagnostics[0]?.code,
    ).toBe("missing-edge-source");

    const suppressed = addFilletFeature(
      {
        ...doc,
        features: doc.features.map((feature) =>
          feature.type === "extrude" ? { ...feature, suppressed: true } : feature,
        ),
      },
      [edgeRef("extrude")],
      2,
    );
    const suppressedResult = rebuildDocument(
      suppressed.doc,
      {},
      countingDeps().deps,
    );
    expect(suppressedResult.features[2]?.status).toBe("error");
    expect(suppressedResult.features[2]?.diagnostics[0]?.code).toBe(
      "nothing-to-fillet",
    );
  });

  it("evaluates and extracts a shell after its body", () => {
    const doc = exampleDoc();
    const added = addShellFeature(doc, [faceRef("extrude")], 2);
    const result = rebuildDocument(added.doc, {}, countingDeps().deps);

    expect(result.status).toBe("ok");
    expect(result.features.map((feature) => feature.type)).toEqual([
      "sketch",
      "extrude",
      "shell",
    ]);
    expect(result.features[2]?.output?.kind).toBe("shell");
    const kernel = extractKernelFeatures(result);
    expect(kernel.map((feature) => feature.kind)).toEqual(["extrude", "shell"]);
    expect(kernel[1]?.kind === "shell" ? kernel[1].thickness : null).toBe(2);
    expect(kernel[1]?.kind === "shell" ? kernel[1].faces : []).toHaveLength(1);
  });

  it("makes shell failures visible instead of silently skipping them", () => {
    const doc = exampleDoc();
    const deps = countingDeps().deps;
    const noBody = rebuildDocument(
      {
        ...doc,
        features: [
          doc.features[0]!,
          ...addShellFeature(doc, [faceRef("extrude")], 2).doc.features.slice(2),
        ],
      },
      {},
      deps,
    );
    expect(noBody.features[1]?.status).toBe("error");
    expect(noBody.features[1]?.diagnostics[0]?.code).toBe("nothing-to-shell");

    const badThickness = rebuildDocument(
      addShellFeature(doc, [faceRef("extrude")], 0).doc,
      {},
      deps,
    );
    expect(badThickness.features[2]?.diagnostics[0]?.code).toBe(
      "invalid-thickness",
    );

    const noFaces = rebuildDocument(
      addShellFeature(doc, [], 2).doc,
      {},
      deps,
    );
    expect(noFaces.features[2]?.diagnostics[0]?.code).toBe("no-open-faces");

    const lost = rebuildDocument(
      addShellFeature(doc, [faceRef("missing")], 2).doc,
      {},
      deps,
    );
    expect(lost.features[2]?.diagnostics[0]?.code).toBe("missing-face-source");

    const suppressed = addShellFeature(
      {
        ...doc,
        features: doc.features.map((feature) =>
          feature.type === "extrude" ? { ...feature, suppressed: true } : feature,
        ),
      },
      [faceRef("extrude")],
      2,
    );
    const suppressedResult = rebuildDocument(suppressed.doc, {}, deps);
    expect(suppressedResult.features[2]?.status).toBe("error");
    expect(suppressedResult.features[2]?.diagnostics[0]?.code).toBe(
      "nothing-to-shell",
    );
  });

  it("evaluates and extracts a revolve around a reference axis", () => {
    const source = createDocument(
      addRectangle(emptySketch(), [10, -10], [20, 10]),
      {
        id: "revolve-doc",
        sketchId: "sketch-r",
        extrudeId: "extrude-r",
      },
    );
    const sketchOnly: Doc = { ...source, features: [source.features[0]!] };
    const added = addRevolveFeature(
      sketchOnly,
      "sketch-r",
      [],
      { kind: "reference", axis: "y" },
      360,
      "new",
      "ccw",
    );
    const result = rebuildDocument(added.doc, {}, countingDeps().deps);
    expect(result.status).toBe("ok");
    expect(result.features[1]?.output?.kind).toBe("revolve");
    const kernel = extractKernelFeatures(result);
    expect(kernel.map((feature) => feature.kind)).toEqual(["revolve"]);
    expect(kernel[0]?.kind === "revolve" ? kernel[0].params.angle : null).toBe(
      360,
    );

    const crossing = addRevolveFeature(
      {
        ...source,
        features: [
          {
            ...source.features[0]!,
            sketch: addRectangle(emptySketch(), [-10, -10], [10, 10]),
          } as SketchFeature,
        ],
      },
      "sketch-r",
      [],
      { kind: "reference", axis: "y" },
      360,
      "new",
      "ccw",
    );
    const crossingResult = rebuildDocument(
      crossing.doc,
      {},
      countingDeps().deps,
    );
    expect(crossingResult.features[1]?.status).toBe("error");
    expect(crossingResult.features[1]?.diagnostics[0]?.code).toBe(
      "profile-crosses-axis",
    );

    const missingAxis = addRevolveFeature(
      sketchOnly,
      "sketch-r",
      [],
      { kind: "line", curveId: "missing" },
      360,
      "new",
      "ccw",
    );
    const missingResult = rebuildDocument(
      missingAxis.doc,
      {},
      countingDeps().deps,
    );
    expect(missingResult.features[1]?.diagnostics[0]?.code).toBe(
      "missing-axis",
    );
  });

  it("evaluates and extracts an offset face after its body", () => {
    const doc = exampleDoc();
    const added = addOffsetFaceFeature(doc, [faceRef("extrude")], 3);
    const result = rebuildDocument(added.doc, {}, countingDeps().deps);

    expect(result.status).toBe("ok");
    expect(result.features.map((feature) => feature.type)).toEqual([
      "sketch",
      "extrude",
      "offset",
    ]);
    expect(result.features[2]?.output?.kind).toBe("offsetFace");
    const kernel = extractKernelFeatures(result);
    expect(kernel.map((feature) => feature.kind)).toEqual([
      "extrude",
      "offsetFace",
    ]);
    expect(
      kernel[1]?.kind === "offsetFace" ? kernel[1].distance : null,
    ).toBe(3);
    expect(
      kernel[1]?.kind === "offsetFace" ? kernel[1].faces : [],
    ).toHaveLength(1);
  });

  it("makes offset failures visible instead of silently skipping them", () => {
    const doc = exampleDoc();
    const deps = countingDeps().deps;
    const noBody = rebuildDocument(
      {
        ...doc,
        features: [
          doc.features[0]!,
          ...addOffsetFaceFeature(doc, [faceRef("extrude")], 2).doc.features.slice(2),
        ],
      },
      {},
      deps,
    );
    expect(noBody.features[1]?.status).toBe("error");
    expect(noBody.features[1]?.diagnostics[0]?.code).toBe("nothing-to-offset");

    const badDistance = rebuildDocument(
      addOffsetFaceFeature(doc, [faceRef("extrude")], 0).doc,
      {},
      deps,
    );
    expect(badDistance.features[2]?.diagnostics[0]?.code).toBe(
      "invalid-distance",
    );

    const noFaces = rebuildDocument(
      addOffsetFaceFeature(doc, [], 2).doc,
      {},
      deps,
    );
    expect(noFaces.features[2]?.diagnostics[0]?.code).toBe("no-faces");

    const lost = rebuildDocument(
      addOffsetFaceFeature(doc, [faceRef("missing")], 2).doc,
      {},
      deps,
    );
    expect(lost.features[2]?.diagnostics[0]?.code).toBe("missing-face-source");

    const suppressed = addOffsetFaceFeature(
      {
        ...doc,
        features: doc.features.map((feature) =>
          feature.type === "extrude" ? { ...feature, suppressed: true } : feature,
        ),
      },
      [faceRef("extrude")],
      2,
    );
    const suppressedResult = rebuildDocument(suppressed.doc, {}, deps);
    expect(suppressedResult.features[2]?.status).toBe("error");
    expect(suppressedResult.features[2]?.diagnostics[0]?.code).toBe(
      "nothing-to-offset",
    );
  });

  it("evaluates and extracts a chamfer in order", () => {
    const doc = exampleDoc();
    const added = addChamferFeature(doc, [edgeRef("extrude")], 1.5);
    const result = rebuildDocument(added.doc, {}, countingDeps().deps);

    expect(result.status).toBe("ok");
    expect(result.features.map((feature) => feature.type)).toEqual([
      "sketch",
      "extrude",
      "chamfer",
    ]);
    expect(result.features[2]?.output?.kind).toBe("chamfer");
    const kernel = extractKernelFeatures(result);
    expect(kernel.map((feature) => feature.kind)).toEqual(["extrude", "chamfer"]);
    expect(
      kernel[1]?.kind === "chamfer" ? kernel[1].distance : null,
    ).toBe(1.5);

    const bad = rebuildDocument(
      addChamferFeature(doc, [edgeRef("extrude")], 0).doc,
      {},
      countingDeps().deps,
    );
    expect(bad.features[2]?.diagnostics[0]?.code).toBe("invalid-distance");
  });
});

function faceRef(source: string): TopoRef {
  return {
    source,
    kind: "face",
    role: "extrude:face_6",
    hint: { entityType: "face", surfaceType: "PLANE" },
  };
}

function edgeRef(source: string): EdgeRef {
  return {
    kind: "edge",
    faces: [
      {
        source,
        kind: "face",
        role: "extrude:face_1",
        hint: { entityType: "face" },
      },
      {
        source,
        kind: "face",
        role: "extrude:face_2",
        hint: { entityType: "face" },
      },
    ],
    hint: { entityType: "edge", length: 12, midpoint: [0, 0, 6] },
  };
}

describe("rebuild cache keys", () => {
  it("canonicalizes object keys and hashes deterministically", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
      '{"a":{"c":3,"d":2},"b":1}',
    );
    expect(stableHash("same")).toBe(stableHash("same"));
    expect(stableHash("a")).not.toBe(stableHash("b"));
  });

  it("clears its entries and bounds a drag-time cache", () => {
    const cache = new RebuildCache(2);
    const result = rebuildDocument(exampleDoc(), { cache }, countingDeps().deps);
    expect(cache.size).toBe(2);
    expect(result.status).toBe("ok");

    rebuildDocument(
      updateExtrudeHeight(exampleDoc(), 20),
      { cache },
      countingDeps().deps,
    );
    expect(cache.size).toBe(2);
    cache.clear();
    expect(cache.size).toBe(0);
  });
});
