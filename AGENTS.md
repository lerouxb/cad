# AGENTS.md

The [interactive history workspace](docs/mockups/01-history.html) is the design reference for the document header,
stage tools, status lines and timeline. The step menu owns Suppress/Unsuppress
and Delete…. The app uses the drawing strip, anchored insert and step menus, and drag-to-reorder. The next design tasks are in [NEXT_STEPS.md](docs/NEXT_STEPS.md).

Instructions for anyone (human or AI) working in this repo.

Develop UI studies interactively in chat with the Visualize skill when available. Keep the study in `work/` and record the chosen behaviour in the relevant design contract once a direction is selected.
Use the [UI study guide](docs/mockups/README.md) when reviewing variants for visual clutter or redundant copy.

## What this is

A browser-based parametric CAD application. The mental model is Autodesk Fusion 360's
core loop:

1. Draw a 2D sketch with geometric and dimensional constraints.
2. Turn it into 3D (extrude, revolve, ...).
3. Keep a **history** of operations.
4. Start new sketches on **faces of the resulting solid**.
5. Edit anything earlier in the history and have everything downstream rebuild.

This is a real B-rep modeler, not a mesh toy. Correctness of the history/rebuild
engine matters more than feature count.

## Status

**M0 through M3 are complete. M4 sketch supports and M5 refinement features
are in progress.** The app
is an editable sketcher driving an exact solid:

- Real: `slvs` adapter, tangent-space constrained dragging of points, whole lines, circles
  and arcs, line/point/rectangle/circle/three-point-arc tools and a parametric corner
  fillet,
  grid + point snapping, automatic horizontal/vertical constraints, exact profile
  extraction (line/arc loops or circles as the body, nested loops/circles as holes;
  arcs extrude as OCCT arc edges, not tessellated), click/shift-click selection,
  cascading delete, a non-destructive planar arrangement for profile faces (crossings and
  T-junctions split into real regions), trim by clicking a line/arc segment with undo,
  explicit profile selection (a filled region or hole becomes a profile; its popover
  offers All/Voids/Auto, `extrude…` and `clear`; multiple regions are extruded and fused
  only after the feature chip), 3D face/edge picking with hover and
  selection highlights, dimensions (point-point, point-line,
  angle, diameter, radius, driving or reference, inline edit/delete and draggable labels),
  selection-popover constraint chips
  (horizontal/vertical, parallel, perpendicular, collinear, equal, point-on-line,
  point-on-circle, tangent, symmetric, midpoint, coincident, fix) whose derived marks
  follow `docs/showcase/CONSTRAINTS.md`, with construction
  geometry, create variants in the tool options row (corner/center/3-point rectangle,
  center/2-/3-point circle, 3-point/centre/tangent arc), a selectable fixed origin +
  X/Y axis reference frame, exact X/Y editing for a selected point,
  undo/redo, DOF/diagnostics, worker protocol, three.js viewport, exact volume/face counts,
  unit + e2e tests. The part is a plain-JSON `Doc` with
  sketch/extrude/datum/fillet/chamfer/shell features, schemaVersion + migrations, autosave to
  IndexedDB, and undoable feature parameters (extrude height and regions, datum
  definition, fillet radius / chamfer distance and edges). The main-thread rebuild walks
  the feature list in order with a prefix cache and per-feature diagnostics. The worker
  receives the successful solid features, caches prefix solids by cache key, applies
  new body/join/cut/intersect booleans, constant-size fillets/chamfers, open-face shells and
  STL/STEP export of the cached prefix and exact measurements, with per-feature build
  statuses. The worker also reports body health (bodies, shells, BRepCheck validity), and
  the file menu opens an export page with those checks. Multi-edge model selection opens the body-selection
  popover; multi-face selection opens the face-selection popover; `fillet` and
  `chamfer` start UI-only drafts that preview through the kernel, then apply as history
  steps.
- UI: one main stage. The bottom timeline switches between the full-stage sketch editor
  and the 3D model. The shell follows the studies: a document header (filename,
  appearance), one stage status line (solver/kernel health, DOF, body stats, view
  controls), numbered timeline steps with output chips and an insert gap, a draggable
  feature popover for parameters, a text tool line
  in sketch mode and a contextual selection popover. No permanent sidebar. The paper/ink
  theme has day/night modes and one highlighter colour (yellow/pink/blue/green), persisted
  in `localStorage`; the static studies in `docs/mockups/` are illustrative and are never
  imported, while their index/notes prose informs the [workspace design contract](docs/WORKSPACE_DESIGN.md).
- Temporary: existing extrudes with an empty region list still resolve to the largest
  material region (legacy documents); new extrude drafts require an explicit profile.
  Trim supports lines, arcs and circles with two distinct intersections; body
  selection starts a sketch on a planar face from the insert gap's `sketch` option,
  and the supporting boundary is projected live as fixed dashed references. Offset and
  midplane datum features are in, with a support picker, 3D preview and ray-picking;
  face-backed datums follow source body edits, lost face support is visible with
  reselect/revert, face sketches can flip sides while keeping that side stable, and the
  support picker previews the chosen plane on a dimmed body, and datum-plane drafts
  preview their candidate frame live. M4's core flow is in. Three-point planes follow earlier sketch-linked datum points. Pick order sets the origin, X direction and side. A fresh browser opens the Mitre bishop with both sketches hidden. The plate fixture is hand-authored
  (`core/sketch/demo.ts` + `core/doc/example.ts`, including a suppressed center-pin
  extrude from the same sketch, a suppressed mounting-holes cut, a suppressed four-edge
  "Rounded plate" fillet and an alternative suppressed "Beveled plate" chamfer so the
  base body, picking coordinates and volume goldens stay stable). `core/doc/examples.ts`
  is the example registry behind the header `example` menu. Four editable workshop
  parts (radio, chair, flywheel and bishop) lead the menu alongside the dimensioned plate.
  Geometry studies include revolve
  tube/half/cone, a multi-shoulder stepped shaft with an arc groove, D-shaped partial
  boss, blind-hole plate, chamfered plate, top-edge fillet plate, shelled tray and the
  rounded/beveled variants. Each example is plain
  JSON and is covered by `e2e/examples.spec.ts`; the
  timeline now lists the real feature history with select,
  inline rename, create, edit, drag-reorder, suppress, delete-cascade, a
  selection-driven history cursor and per-feature status/diagnostics. `.cad` download/open/rename/new, blind/symmetric/
  through-all extrudes, a local file list with copy/delete/open/download/rename/new, and
  JSON-safe TopoRefs on face picks are in. Role tables now survive joins/cuts via
  `updateRoles`. Free 3D sketches, splines/text/images and drawing exports are out of
  scope.

Use [NEXT_STEPS.md](docs/NEXT_STEPS.md) for the current queue and
[PLAN.md](docs/PLAN.md) for milestone status, dependencies and deferred geometry.
Scripted features (editable code behind a sketch/feature) and the command/AI layer are
planned in **M8.5 / ADR-0005**.

**E2E.** Import the `app` fixture from `e2e/support/app.ts`. It keeps one warm
WASM page per worker and restores the preferences and starting document for every
test. The default is the plate. Use `test.use({ startingExample: "punch-and-die" })`
for a spec, or `testWithExample("listening-room")` for one journey. A test that
opens its own file can use `testWithExample(null)`. For drawing on a fresh XY
sketch, use `{ emptySketch: page }` to start directly in the editor. Extend the shared reset when
a new UI mode persists. Wait for the camera to settle before picking after an
orbit. Before adding a browser test, look for a journey that already reaches
the state you need. Prefer an assertion at that point, or a short natural next
action in a named `test.step`. Give a different setup or an independent failure
or recovery path its own case. See [Testing](docs/TESTING.md) for examples.

## Stack (decided)

| Concern | Choice | Notes |
| --- | --- | --- |
| Language | TypeScript, `strict` | No `any` in `src/core` without a comment. |
| Runtime | Node from `.nvmrc` (26.x) | `nvm use` before `npm install`. |
| Build | Vite | Worker format is ESM. |
| UI | React (current stable) + Zustand | Zustand holds the document + ephemeral editor state. |
| 3D view | three.js | Not react-three-fiber; keep the scene imperative. |
| 2D solver | `slvs` (SolveSpace WASM) | npm package, install `slvs@stable`. |
| 3D kernel | `brepjs` + `occt-wasm` | OCCT compiled to WASM, runs in a Web Worker. |
| Tests | Vitest + Playwright | `npm test` / `npm run e2e`. |

**License:** `slvs` is GPLv3, so this application is GPLv3. Do not add a dependency
whose license is incompatible with that. `brepjs` is Apache-2.0, `three` is MIT.

Rationale and alternatives are in `docs/ARCHITECTURE.md` and `docs/decisions/`.

## Commands

```bash
npm run dev        # vite dev server
npm run build      # typecheck + production build
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run check:typography  # typography token audit (mockups + src/app/app.css)
npm test           # vitest run
npm run e2e -- e2e/measure.spec.ts   # focused Chromium pass, fail fast
npm run precommit  # verify, then the full fail-fast Chromium suite on a production build
npm run e2e:resume # continue the last full pass after a scoped fix
npm run e2e:all    # report every failure in CI
npm run verify     # typecheck + lint + typography audit + test  <-- run this before saying you're done
```

After updating the geometry dependencies, restart the running development server with
`npm run dev -- --force` and reload the CAD tab. This refreshes Vite’s dependency cache
and starts a new geometry worker.

**While editing**, run the owning spec or a named test, for example
`npm run e2e -- e2e/measure.spec.ts -g "mounting holes"`. Use
`npm run verify` for the cached typecheck, lint, typography audit and unit tests.
An unchanged file reuses its lint result. Keep feature-specific code in its
own module when working on the app shell.

Commit each verified feature, fix or fixture as it lands. Check `git status` before moving to the next queue item and stage the files that belong together.

**Before committing**, run `npm run precommit`. It builds the production app
and stops Chromium on the first failure. Reproduce the failure by file and
line with the focused command, fix it, and rerun that case. Then run
`npm run verify && npm run e2e:resume` to finish the full pass. The checkpoint
includes completed passes only, so interrupted workers, unstarted cases and new
tests get a turn. Focused runs have their own trace directory.

Use `npm run e2e:full` for a fresh browser pass if the fix affects already-passed
coverage beyond the cases you rechecked, particularly after a shared fixture,
kernel or rebuild change. A successful full pass clears its checkpoint.
`precommit` is an explicit npm command.

## Repo map

```
src/
  app/            React shell: layout, toolbar, panel, viewport overlay
  viewer/         three.js: scene, camera, grid, meshing, framing
  sketch/         sketch-mode UI: SVG overlay, tools, dimension labels
  core/
    doc/          (M3) document types, schema version, migrations
    sketch/       types, slvs adapter, drag projection, create/edit, dimensions,
                  loop extraction
    features/     feature evaluators (extrude today)
    rebuild/      (M3) rebuild pipeline, caching, topological references
    kernel/       brepjs worker client + protocol
  workers/
    kernel.worker.ts
  ui/             useElementSize, useHistory (snapshot undo/redo)
e2e/              Playwright smoke tests
docs/
  ARCHITECTURE.md
  PLAN.md
  decisions/      ADRs, numbered
```

## Invariants (do not break these)

1. **The document is plain JSON.** No kernel objects, no WASM handles, no `Shape`
   instances, no class instances that can't be `structuredClone`d. It must survive
   `JSON.stringify` → `JSON.parse` and still rebuild identically.
2. **Never store face/edge indices, triangle indices, or OCCT hashes** as references.
   Use `TopoRef` (a role + geometric hint), resolved at rebuild time. See
   `docs/ARCHITECTURE.md#7-topological-naming`.
3. **Rebuild is deterministic.** Same document in → same solid out. No dependence on
   selection order, iteration order of `Map`, wall clock, or randomness.
4. **All OCCT work happens in the worker.** The main thread must never import the
   kernel. The UI must stay interactive while a rebuild runs.
5. **slvs entity handles are ephemeral.** They are only valid until the next
   `clearSketch()`. Never persist them; rebuild the solver input from our own model on
   every solve and throw the handles away.
6. **Sketch geometry is 2D and plane-local.** Placement lives in the sketch's plane
   frame, never in the points. No 3D coordinates in sketch entities.
7. **Millimetres, Z-up, right-handed.** Model space is Z-up (CAD convention, matches
   OCCT). Set `camera.up = (0,0,1)` and keep one convention end to end. Never convert
   units implicitly.
8. **Any document schema change bumps `schemaVersion` and adds a migration** in
   `core/doc/migrations.ts`. Old files must keep opening.
9. **A feature that fails must be visible.** Mark it errored, skip it, and tell the
   user which feature broke and why. Never silently drop geometry.
10. **Dispose kernel memory.** OCCT is manual-memory C++. Use `using` / `Symbol.dispose`,
    and never dispose a shape the kernel still owns (for example a result borrowed from a
    `csg.Evaluator` cache). A leak kills the tab.

## Conventions

- Feature/entity/constraint IDs are opaque strings (nanoid), generated at creation.
  They are stable for the life of the document. Renaming/reordering never changes them.
- All user-visible lengths in mm, angles in degrees (convert at the solver boundary).
- Pure model logic lives in `core/` and has no React or three.js imports. Drawing
  operations are pure functions in `core/sketch/create.ts`; the canvas only reports
  gestures.
- All sketch mutations go through `useHistory` (`ui/useHistory.ts`). One gesture = one
  undo entry: pass a `mergeKey` while dragging a point or slider and call `endMerge()`
  on pointer-up. Never push one entry per pointer-move.
- **Selection is ephemeral UI state, never document state.** It is not undoable, not
  persisted, and is cleared on tool change, Escape, and delete. Selection ids are checked
  against the current sketch before use (undo can remove them).
- **Input modes are governed by `docs/showcase/MODES.md`.** It is the source of truth for
  what Enter, Escape, a background click, a timeline click and Delete do in every mode.
  A new mode must fill in those five cells and join the Escape stack; do not add a
  component-local key listener that races the global one.
- **Sketch annotation rules are in `docs/showcase/CONSTRAINTS.md`.** It is the source of
  truth for constraint marks, dimensions, states and placement; `constraints.html` is the
  visual atlas. A new constraint or measurement updates both, and the marks stay a derived
  UI layer — never document state. A mark is the handle for its constraint: hover links the
  companions and participants, click selects the whole constraint, Backspace/Delete removes
  it. Constraint selection is ephemeral UI state. Selecting a constraint highlights its
  own mark (badge background/glyph) and participants; selecting geometry washes only the
  geometry and leaves its constraints quiet. Connector segments and the active symmetric
  axis are visual only (`pointerEvents:none`); badges/glyphs are the hit targets. A
  symmetric tie is dashed and its chevrons sit on the connector about 10 screen px either
  side of the axis crossing, not at the participants (at 6 px the pair reads as one
  blob); a fix pin is lifted above the point on a stem. The perpendicular mark is an
  offset L, not a closed square. The badge text uses the mono token at 9 px, and
  point-on-line/midpoint/tangent ticks are longer than equal ticks. Every stroked mark
  shape carries `vector-effect="non-scaling-stroke"` **on the shape itself**: the property
  is not inherited, so a group-level value lets the stroke width scale with the viewBox
  and turns chevrons/ticks into blobs at high zoom. Invisible pick targets
  use `fill="none"`/`pointer-events: all`, and the hit targets and constraint-mark layer
  opt out of forced-colors repaint, so a hit halo can never show as a dark block.
- **Selection families and actions are in `docs/showcase/SELECTION.md`.** A click selects;
  feature actions are chips in the same selection popover (a profile offers
  `extrude`/`revolve`, a face offers `new sketch`/`offset face`/`shell`, edges offer
  `fillet`/`chamfer`). No click starts a feature. One family at a time; sketch geometry +
  dimensions is the only allowed mix. Box/lasso follows the filter and Backspace deletes
  the resulting sketch selection. **Selection looks the same in both stages:** a selected
  line/edge is a highlighter block (soft token) under an ink centerline, a selected
  face/region is a highlighter wash with the ink boundary visible, and hover is the same
  block at lower opacity. Never a single opaque highlighter line. `SELECTION.md` §8/S15.
- **Boolean operations are one contract.** `docs/showcase/BOOLEANS.md` is the source
  of truth. Every solid feature that adds/removes material offers exactly
  `new body` / `join` / `cut` / `intersect` in one segmented row, in that order; never
  `new` and never a dropdown. `new body` keeps the result-body preview; **join**
  highlights the material it adds in the highlighter; **cut** shows the removed
  volume in cut red; **intersect** keeps the overlap normal and ghosts everything
  outside it (never red). The result body is not repainted. Offset
  faces is **not** a boolean row: `out`/`in` is a signed distance that reuses the
  added/removed/ghost preview. Cut/intersect need a base and a non-empty result;
  no base/no overlap is a visible error, never an empty step or a silent operation
  change. Through all is cut-only. The timeline chip stays `+`/`→`; `−` means
  consumes. Extrude/revolve and offset now share the added/removed/ghost preview;
  the offset-face diff remains the simplest reference implementation.
- **Feature-form inputs follow `docs/showcase/PICKS.md`.** There are three pick patterns:
  model faces/edges are **always live** on the stage (plain click toggles, Shift adds, no
  pick button, the form forces the matching filter and restores `all`); profiles use a
  model `pick` / `done` click/box/lasso mode and a region list; a single axis/support uses
  a row + `pick` with a candidate mode (Escape exits the pick first, never a chip wall).
  Every multi input is a row (`faces 2 selected`) then a list directly under it
  (`Face 1 · planar · 640 mm² · remove`) **before** the value row; the list scrolls and is
  the truth. Empty inputs show `0 selected` and disable the primary; an empty model click
  cancels a model form (the project form included). Summary is `value · input` for
  modifications and `size · operation · input` for booleans. A lost revolve axis is named
  `lost · line removed` and re-picked. A shell marks each lost opening and offers
  Reselect in its row. Fillets and chamfers offer the same repair for each lost edge. Offset Faces supports the same repair and preserves the signed distance.
  The new-sketch support row uses Pick for a model face, world plane or named datum.
- **Offset Faces** uses signed face references and operates on one cached body.
  See `docs/showcase/OFFSET_FACES.md`. Planar offsets sweep perpendicular
  walls and loft convex straight boundaries against slanted neighbours.
  Adjacent planar sets resolve each supporting plane after each move.
  Full cylindrical walls with planar rims move by an annulus over their own
  height. Partial cylinders require radial caps. Complete faces of a full
  revolve can rebuild from its exact line/arc section and replay extrude cuts and joins.
  Extruded line/arc outlines also support moving a single side wall while preserving
  the contact angles and replaying later extrusion tools. Trimmed curved patches,
  solid-feature fillets and mixed plane/cylinder sets remain
  limited. Preserve the earlier solid, selected face lineage and signed
  added/removed preview. Pass the boolean result directly to `unifySameDomain`.
  The kernel isolates shared edges internally so subsequent offsets can reuse the prefix. If a
  kernel build still leaves one adjacent cylinder split (seen on a filleted plate after a
  top-face offset), `topoRefs` coalesces adjacent same-surface faces for refs, the seam
  edge is not drawn and the face count is the logical one; the B-rep itself is untouched.
  Do not replace the feature with a whole-body `offset`, a shell or a scale.
- **Revolve is a history step around a selected axis.** `docs/showcase/REVOLVE.md`
  is the contract. `RevolveFeature` stores `sketchId`, regions, an explicit axis
  (a sketch line, X/Y reference, straight model edge or datum axis), a 1–360° angle, a partial direction and
  new body/join/cut/intersect. The profile popover's `revolve…` chip starts the draft; the
  form follows PICKS with a profile `pick` / `done` row and an
  `axis · line N · construction · pick` row. Clicking a candidate sketch line or the X/Y
  reference in the stage sets the axis (no silent default), and the candidates are
  highlighted during the pick. It validates that every region stays on one side of the
  infinite axis or touches it, previews through the worker with the shared boolean diff and
  inserts a re-editable step. A sketch edit that deletes the line is a lost axis
  (`lost · line removed`), never a retarget; `pick` reselects it. Resolve model edges and named axes against the preceding body history in the worker. The source sketch overlay shows the
  start profile, and partial revolves show the end-profile ghost and draggable angle arc.
- The worker protocol is a discriminated union in `core/kernel/protocol.ts`. Both
  sides import the same types.
- Prefer small, explicit functions over clever abstractions. This domain is already
  hard enough.

## Domain gotchas

- `slvs`'s API takes **entity objects**, not handles, and every unused argument slot
  must be the module's `slvs.E_NONE` object (not a hand-made `{h:0}`). Read
  `node_modules/slvs/slvs.d.ts` before calling it.
- **Bad slvs arguments abort the whole WASM instance** (`Platform::FatalError`), and that
  is not catchable. Validate entity types in the adapter before calling; be able to
  re-instantiate the module if it dies. Notably `addCircle`/`addArc` require a **3D**
  normal (`addNormal3D(g, 1, 0, 0, 0)`), not `addNormal2D`.
- **Group 0 is free reference geometry.** `Slvs_SolveSketch` only adds parameters from
  the group it solves, so entities created in group 0 are constants. Use that for the
  sketch origin / projected edges (real anchors), and for 2D circle/arc normals — a
  normal in the solved group adds 3 phantom DOF.
- `solveSketch().dof` includes **6** DOF from the base workplane's rigid-body frame.
  Subtract 6 for the sketch's in-plane DOF. Measured: empty = 6, one free point = 8,
  rectangle (h/v + anchored corner) = 8 → 2 (width + height).
- **Reference dimensions are annotations.** `driving: false` must be skipped by the
  solver *and* by the drag Jacobian (`core/sketch/drag.ts`); otherwise a reference
  measurement silently constrains the geometry or lies about the DOF. Every new
  constraint type needs a residual/gradient there.
- Line drags pass **both endpoints as targets** (`solveDragTargets`); the projection may
  turn a translation into a stretch. **Support geometry stays put for both point and
  line drags**: `frozenSupportPoints(sketch, targets)` collects the line/circle points a
  dragged point is snapped to, follows shared points through the connected curve network,
  and freezes them (`solveDragTargets(..., { frozen })`). A point/line snapped to a box
  slides along the box edge instead of resizing the box; a whole-line drag additionally
  preserves the line's current direction with a temporary angle row (unless an existing
  constraint says otherwise). Rectangle corners with no snapped support still resize their
  own curves as before. A line/circle drag waits for a 3 px movement before
  applying, so click and shift-click do not nudge geometry. A slightly-off grab near a
  free line endpoint still drags that endpoint (within 2.2× the point hit radius);
  otherwise it starts a whole-line translation and both points appear to move together.
  The drag projection also re-pins points with no constraint path to the dragged point:
  SolveSpace drifts unrelated free variables while converging, so a point on one
  projected edge would otherwise creep when dragging a point on another edge. The origin
  marker must stay
  `pointerEvents="none"` — it is drawn above the curve hit targets and otherwise eats the
  grab.
- Dimension labels stop `pointerdown` propagation. Without that the SVG's pan handler
  captures the pointer on press and the label never receives a `dblclick`; this is subtle
  and easy to regress. Label dragging only captures the pointer after a 3 px movement, for
  the same reason. Dimension groups use a `grab` cursor and a `<title>` because the
  labels are draggable; don't change that to `text` without keeping the affordance.
- **Finishing a sketch line:** Enter commits an open polyline with at least two points;
  double-click also commits; Escape cancels. The Enter listener lives in `SketchCanvas`
  because the draft is canvas-local. Touchpad pinch is `ctrl+wheel` with small deltas;
  the SVG zoom clamps that case separately from a mouse wheel.
- The fixed origin/reference points are included in the arrangement's position map: a
  user can start a line or centre a circle on the origin, and the graph must still
  connect it. Circle centres that are reference points still get synthetic arc nodes.
- **Arcs are CCW from `start` to `end` around a group-0 +Z normal.** `addArc` flips the
  endpoints so the clicked through-point lies on that sweep; there is no `clockwise`
  flag. The solver's arc entity enforces equal radius, and the drag projection adds the
  same first-order row. Arc radii are derived from centre + start, not stored on the curve.
- **Line tangency accepts a full circle or an arc sharing an endpoint.** A full circle uses a temporary contact point on the circle and line and a perpendicular radius in the solver. These helpers never enter the document. The installed solver also supports shared-endpoint arc–arc tangency via `C_CURVE_CURVE_TANGENT`. See [solver trials](docs/LIMITATIONS.md#u3u4u5--slvs-gaps). For the arc–line case use
  `addConstraint(C_ARC_LINE_TANGENT, …, arc, line, …, other)` — `s.tangent()` aborts the
  WASM instance when its endpoint-equality check fails. `other` is true when the shared
  endpoint is `arc.end`. A tangent-arc creation therefore has to start on a line
  endpoint; a click on the line's interior has no shared endpoint to constrain.
- **Collinear has no `slvs` primitive.** One `collinear` document constraint maps to
  `parallel` plus a point-on-line from the movable line's first endpoint to the other
  line; when the lines already share an endpoint, `parallel` alone is exact. Both
  handles map back to the one constraint id, the drag projection adds both rows, and the
  chip releases the pair as one action. Do not add a second chip for the point-on-line.
- **Symmetric accepts two edges plus an axis.** Besides the original two points + axis,
  selecting three lines adds two point-pair `symmetric` constraints in one action. The
  axis is the selected reference line if there is one, otherwise the **last selected**
  line. Pair the endpoints by reflecting one edge across the axis and taking the nearest
  unused endpoint of the other; this is the rectangle-about-a-centreline workflow and
  needs no new solver or drag row (each pair is the existing constraint).
- **Join is the default only when there is a body to join.** A new extrude's operation is
  `join` when the document has an unsuppressed extrude **or revolve** body, else `new`;
  `join` is disabled in a new draft with no base (`OperationRow`'s `canJoin`), so there is
  no doomed join to fall back from. A new extrude appends to the end of history, so its
  base is the document's body; a new revolve inserts after its sketch, so its base is the
  prefix through that sketch. An existing feature with a lost base keeps `join` enabled
  and surfaces the worker error ("Nothing exists to join."); the timeline step reports
  it — do not silently rewrite a stored operation. Extrude and revolve joins require one connected solid. Lost-body
  follow-the-merge is a recovery offer, never automatic.
- **Angle dimension values are degrees** in the `slvs` API. `C_SYMMETRIC_LINE` takes the
  two points in `ptA`/`ptB` and the axis line in `entityA`; the npm helper has a different
  signature from its `.d.ts`.
- The fillet creates two new tangent points that are shared by the arc and the two lines,
  then adds tangent constraints and a driving **diameter** dimension. If no other curve
  uses the old corner, it is removed. If another curve, dimension or anchor still uses it
  (the demo's construction diagonal and origin coincidence), the point is kept at the
  sharp intersection as a **construction point** and constrained with point-on-line to
  both trimmed lines. The diagonal and the origin coincidence stay exactly where they
  were; the boundary uses the arc. The old corner is marked construction when every
  remaining curve that uses it is construction. Constraints that referred to the
  pre-trim segments are replaced; all other constraints, including Fix and fixed-point
  coincidences, are preserved.
- `ProfileLoop.kind = "path"` carries exact line/arc segments plus a sampled polygon for
  containment/validation. The kernel assembles `threePointArc` edges; the sampled points
  are never used to extrude. `ensureCounterClockwise` must reverse the segments, not just
  the points.
- **The document is the source of truth.** `Doc` holds only plain JSON: schemaVersion,
  id/name, and typed `SketchFeature` / `ExtrudeFeature` records. Solver output is derived
  UI state, never persisted. `core/doc/migrations.ts` migrates on load and rejects
  malformed or newer documents; `core/doc/persistence.ts` saves each document in a revision-checked IndexedDB transaction. Legacy `cad.doc` and library entries migrate on open.
  `primarySketch` / `primaryExtrudeFeature` / `updatePrimarySketch` are the selectors
  App uses so component state does not become a second document.
- **Rebuild is ordered, cached and explicit.** `core/rebuild` walks `doc.features` in
  order. `cacheKey = hash(canonical(feature), upstreamKey)`, so a height/region edit reuses
  the solved sketch and a sketch edit invalidates the extrude. Every feature returns
  `status` + diagnostics; App extracts the successful solid features and sends them to the
  worker. The cache is bounded and in-memory. `selectExtrudeRegions` is shared by App and
  the engine so the auto/largest material fallback cannot drift.
- **Imported and transformed bodies (v33).** A single-solid STEP import embeds its source in the
  document. Its feature ID identifies the body. Rotational Move / Copy uses a signed angle in
  degrees and a world axis through an XYZ pivot in mm. Mirror Body resolves a world or named
  datum plane and keeps the original. The mirror feature ID identifies the reflected copy.
  Transform face roles with the worker's history so downstream picks follow edits.
- **Independent outputs (v24–25).** Use `bodyCreatorId` to resolve an output’s creating step.
  A multi-profile extrude groups connected regions. A plane split creates two signed
  output IDs and consumes its input only when both sides succeed. Later features reference
  a particular body ID. See ADR 0009 and ADR 0010.
- **Combine (v23).** A Combine feature stores existing target and tool IDs, the
  boolean operation and `keepTool`. Only a successful boolean replaces the target
  and optionally consumes the tool. The prefix owns both input solids. Rebuild,
  measurement and export follow body IDs. Keep tool retains the tool’s own face
  roles, while faces it contributes to the target use Combine’s origin.
- **Body controls and Move (v22).** Store `bodyName`, `bodyHidden` and `appearance` on
  the creator. Exclude them from geometry cache keys. Isolate and appearance previews
  are view state. A Move feature stores the creator’s ID and a world-space delta in
  millimetres. Both draft and edit translate the B-rep in the worker and evolve face
  roles so measurements, export and later features use the translated solid.
- **The worker builds an ordered set of bodies.** Each New body extrude or revolve
  owns a body identified by its immutable feature ID. Schema v21 records
  `targetBodyId` on booleans. Migrations bind the sole earlier body in legacy files.
  Each prefix shares unchanged solids and their roles with earlier snapshots.
  A modification replaces its target alone. A failed step reports a diagnostic,
  preserves the last good bodies and invalidates cached downstream results.
  Apply visibility at rendering and picking time. Keep hidden bodies available
  for rebuilds and document export.

- **Measure mode and ordinary model selections share the exact kernel readout.**
  Ordinary selections of one or two faces or edges request measurements for the displayed
  prefix. Two complete circular rims show both minimum clearance and centre spacing.
  Keep selection measurements separate from the Measure mode’s ephemeral targets. The model tool row
  has `select / box / lasso / measure` (Escape or the tool keys leave it). `m` toggles it.
  Picks feed an ephemeral target list of up to two faces/edges (click again to remove, a
  third replaces the oldest); the targets are highlighted with the same overlays but never
  touch the document selection or `bodyPick`. A `measure` worker request takes the rendered
  prefix's `cacheKey` and resolves the refs there: no targets → volume, surface area and
  centre of mass (`measureVolumeProps` / `measureSurfaceProps`); one face → area + all-wire
  perimeter + centre; one edge → length and, for a `CIRCLE`, the circumradius from three
  sampled points; two targets → exact minimum distance (`measureDistance`) plus the acute
  angle between two planar faces' normals or two `LINE` edges' directions. Absent fields
  mean "not applicable", never zero. The popover rows are the readout; there is no primary.
  Opening measure cancels the open operation the way its cancel would (`cancelOpenOperation`,
  MODES.md D5), not a silent `dismissEditor`. MODES.md §3.2 row M15 owns its five cells.
- **Body health comes from OCCT, not from counting seam edges.** `BodyStats` carries
  `bodies` (`getSolids`), `shells` (`getShells`) and `valid` (`isValid`, BRepCheck:
  closed shells + consistent orientation). Do **not** report a raw "open edge" count:
  a seam edge (the cylinder's seam on a hole) belongs to one face and `facesOfEdge` /
  `edgesOfFace` dedupe it, so a perfectly watertight plate looks like it has an open edge.
  The stage foot shows `1 body · 1 shell · watertight` (or `invalid`), and the export page
  derives "no open edges / outward normals" from the same `valid` flag. The health span is
  `body-health` with `data-bodies`/`data-shells`/`data-valid` for tests.
- **Export is derived from the cached prefix, not the mesh or the document.** The
  main thread picks the last successful *solid* feature of the rendered rebuild and sends its
  `cacheKey`; the worker exports the cached prefix solid (`exportSTL` with the same 0.05
  tolerance as the stage mesh, so the binary triangle count equals `data-triangles`, or
  `exportSTEP`, which starts `ISO-10303-21;`). Drafts are not in the rebuild, so a preview
  never leaks into a file. The file menu's `export…` opens the export page
  (`ExportPopover`, mockup 05): body/watertight, volume, triangles, units, scale, exact
  binary STL size, build-volume fit (a documented 220 × 220 × 250 default), the shell /
  open-edge / normals checks, and the two export actions. The actions are disabled unless
  the body is valid. Opening the page dismisses live editors/drafts and the stage
  selection so they do not peek out behind it; a successful export closes it. The page is
  disabled entirely when the prefix has no body (e.g. the first sketch step). If the key is
  missing — a failed feature cleared the prefix cache — the worker returns a visible "not
  ready to export" error instead of exporting a stale or disposed solid. `downloadBlob` is
  the one download path.
- **A shell removes the selected open faces and hollows the rest.** Schema v11 adds
  `ShellFeature` (`faces: TopoRef[]`, `thickness`). The worker resolves each face against
  the prefix, calls `shellWithEvolution(solid, openFaces, thickness)`, re-derives the old
  face roles geometrically (the outer faces keep their role; the removed face drops) and
  names every unclaimed inner/rim face under the feature as `shell:face_<i>`, so the step
  highlight and downstream picks work. OCCT silently returns a *larger* solid when the wall
  is thicker than the body can absorb (50 mm on a 12 mm plate), so the worker rejects a
  result that does not shrink or that escapes the pre-shell bounds: "The shell thickness is
  too large for this body." A new shell is a UI-only draft that previews through the
  kernel; editing an existing shell commits live, and cancel restores only its faces and
  thickness. Selecting a shell step switches the model filter to `faces` while the form is
  open and restores `all` on close.
- **Fillets/chamfers name their generated faces and re-derive roles.**
  `filletWithEvolution`/`chamferWithEvolution` return an **empty evolution on OCCT**, so
  `updateRoles` cannot carry roles across. After each blend the worker reattaches every
  old role to the trimmed result face by surface type + normal + sampled containment,
  then names the generated faces under the feature (`fillet:round:<i>`,
  `chamfer:round:<i>`) by finding the new face adjacent to both pre-blend faces. That is
  what makes the step highlight, downstream `EdgeRef`s and face picks work. Do not trust
  `evolution.generated` for fillet/chamfer faces.
- **An `EdgeRef` is a face pair, not an edge hash.** `{ faces: [TopoRef, TopoRef], hint }`
  resolves by resolving both faces (role first, geometric fallback) and taking
  `sharedEdges`; the length/midpoint hint breaks a tie. Edge picks carry it from the
  worker's `edgeGroups`; the mesh edge `edgeId` is `getHashCode(edge)`, and the edge ref is
  captured from the same BREP edges. Never persist an edge hash or a mesh group index.
  **UI identity includes the hint:** `edgeRefKey` is the face pair plus the captured
  length/midpoint. Two distinct edges can bound the same face pair (a role can map to
  several faces after a boolean, or two tangent/coincident arcs); a face-pair-only key made
  `setHover` skip the second edge and collapsed both into one selection. On the cat-face
  regression body the bottom-left arc and the long top arc are both `face_4|face_1`.
  `edgeFaceKey` is the pair-only fallback the viewer uses to reattach a selection after a
  rebuild moved the hints (nearest midpoint wins). Never compare edges for picking or
  multi-selection with the face pair alone.
- **A new fillet is a UI-only preview.** App appends a synthetic `fillet-draft`
  `KernelFeature` to the kernel list while the draft is open; cancelling drops it, applying
  inserts a real `FilletFeature`. Edge picks whose face source is `fillet-draft` or the
  feature being edited are rejected so the draft can never reference its own output.
  Editing an existing fillet commits radius/edge changes live and `cancel` restores the
  baseline, exactly like the extrude popover.
- **Worker solids are cloned out of their disposal scope.** `buildSolid` uses
  `withScope` for wires/faces/originals and returns `clone(solid)`; the cache owns those
  clones and disposes them on eviction. Do not return a scoped handle.
- **Cached solids and mesh buffers:** call `clearMeshCache()` before meshing a cached
  solid. A previous request transferred the mesh's ArrayBuffers, which detaches them;
  re-meshing the same cached solid without clearing the mesh cache throws "detached
  ArrayBuffer" on postMessage. This showed up as a volume that did not update after undo.
- **Body picking is group-based and ephemeral.** `faceGroups` carry index ranges plus
  `faceId`/`origin` and a `TopoRef`; `edgeGroups` carry `edgeId` ranges plus an `EdgeRef`.
  `src/viewer/picking.ts` maps a triangle index to a face group and a LineSegments vertex
  index to an edge group. `edgeGroups` may be segment- or vertex-indexed depending on the
  kernel build; call `edgeUnitForMesh`. Edges win only when their ray hit is not behind
  the face, so hidden back edges cannot steal a face click. Hover and selected overlays
  are separate groups; `BodyPick` is UI state, never `Doc`. A rebuild keeps a selection
  whose stable ref still exists (so a fillet draft survives its preview), and drops one
  whose ref is gone; Escape clears everything. `Shift` on an edge toggles it in the
  multi-edge set. e2e picking coordinates rely on Fit view; call it before hovering.
  Hovering also publishes the edge length (`data-hover-edge-length`) so tests can find
  edges without clicking.
- **`BodyStats.bounds` is tessellation bounds.** It is exact for axis-aligned planar
  profiles but curved meshes sample inside the true circle; round golden comparisons.
- **Regions are faces, not every cycle.** `planarArrangement` splits line/arc segments at
  crossings, T-junctions and circle crossings without touching the document. A circle with
  at least two contacts is replaced by arc segments around the same centre (so a chord
  through a hole becomes two half-disks); an untouched circle stays a whole circle
  candidate. `findLoops` is a **half-edge walk** over the split graph: it keeps bounded
  CCW faces and discards the unbounded CW face. Do not reintroduce simple-cycle
  enumeration or the old "smaller cycle sharing a curve means subdivision" filter — that
  dropped real material faces when a line cut a hole (see the
  `circle-through-hole.cad.json` regression). A containment tree is only needed for
  disconnected nested loops/circles. **Every depth is a selectable profile**: even depth
  is material, odd depth is the negative space of its parent, and each region's direct
  children are its holes. A circle inside a rectangle is therefore both the rectangle's
  hole and a disk-shaped void profile. Auto falls back to the largest *material* region;
  **All** selects material regions, **Voids** selects the negative-space profiles, and
  clicking inside a hole selects it. Region ids hash the outer + direct-hole curve ids; a
  split piece gets `${sourceId}~${index}`. Void fills are transparent until selected;
  `data-region-kind` exposes the parity for tests.
  `profileFromSketch` is the legacy "largest loop" helper used by old tests; the app uses
  regions.
- **Trim materializes only the cuts it keeps.** `trimCurveAt` uses the arrangement to pick
  the clicked piece, creates real points at the kept boundaries, replaces the source curve
  with the kept pieces, and remaps constraints. Two kept line pieces get a parallel
  constraint (collinearity); two kept arcs get point-on-circle links from the second
  piece to the first so the radii stay equal. A constraint that cannot be carried over is
  removed explicitly and reported in the trim status line.
- `pruneSketch` removes orphaned points/constraints after structural edits. Both
  `deleteEntities` and `pruneSketch` must keep `pointOnLine`; missing that case silently
  drops valid constraints.
- Reference axes intercept clicks along x = 0 / y = 0 before region fills; e2e region
  clicks must be off-axis.
- **`ExtrudeParams` is `{ regions, height }`**, not one outer + holes. The worker extrudes
  each region and `fuseAll`s multiple solids. Region fills use `data-region-id` and
  `data-region-bounds` (the latter replaces the old outer polygon for e2e bounds).
- **Reference geometry is separate from user geometry.** `Sketch.references` holds the
  fixed origin and the X/Y axes; they are not in `sketch.points/curves`, so profiles,
  point indices and deletion stay clean. Use `allPoints(sketch)` / `allCurves(sketch)`
  whenever code may need to resolve an id that can be the origin or an axis. The solver
  adds reference points as group-0 anchors and reference lines with fixed endpoints; they
  contribute no DOF.
- Reference axes use `data-reference-id`, not `data-geometry-id`, so e2e geometry
  locators do not count them. The origin hit target sits above the axes but below user
  geometry, so grabbing a curve/point at (0,0) still wins; select the origin where no user
  geometry overlaps it.
- **Standalone points are real solver geometry, not reference geometry.**
  `SketchPoint.standalone` (schema v2) is set by the point tool so `deleteEntities` and
  `pruneSketch` keep a point that no curve uses. They are normal points (selectable,
  draggable, constrainable, dimensionable, hollow-styled) and are ignored by
  `regionsFromSketch`. Do not mark them `fixed` or `construction`: both are hidden from
  selection/snapping. Clicking an existing point with the point tool must not stack a
  duplicate.
- The point coordinate editor calls `solveDrag` with the typed X/Y, exactly like dropping
  the cursor there. An unconstrained point moves exactly; a constrained point projects
  onto its feasible set; a fully constrained point returns `null` and stays put.
- **The sketch grid is adaptive and the snap grid.** `core/sketch/grid.ts` picks a
  1/2/5 × 10ⁿ step so minor cells stay roughly 16–40 px; the stage-foot input overrides
  it with any mm value and `auto` restores it. Snap is independent of grid visibility.
  Do not reintroduce a fixed 10 mm grid.
- **Every feature length uses the same control.** `MeasureField` is a range slider plus
  an exact number field and unit: extrude distance, fillet radius, chamfer distance,
  datum offset, shell thickness and the sketch corner fillet all use it. Do not add a bare number for a
  new length. Blends use an adaptive quick-adjust ceiling (half the shortest selected
  edge/body dimension); the sketch fillet uses 45% of the shorter adjacent line. The
  number field may exceed the slider range (e.g. to surface a failure), so the rail is a
  shortcut, never a hard limit.
- **Feature forms live in the draggable popover, not the timeline.** `FeaturePopover`
  holds the extrude sketch picker, height, direction, operation, end and the
  `select profiles` hand-off. **Selecting a step is how you edit it**: a sketch opens the
  sketch canvas, an extrude opens this popover, a datum opens `DatumPlanePopover`. There
  is no footer `edit` command, no `rename` command (double-click a step name) and no
  footer `select profiles`. **Selection is also the history cursor**: the stage renders
  only the prefix through the selected step, and later steps are paused/dimmed. There is
  no roll-back/roll-forward command. The three-dot step menu owns suppress/unsuppress and delete. The delete
  confirmation lists affected steps. The output row offers creation actions and the
  lower line offers lost-support recovery. A `pointerdown` on
  the model background cancels an open feature/datum editor with the same revert
  semantics as its footer `cancel`; popovers, sketch tools and the stage-foot view
  controls are exempt. **Exception:** an extrude/revolve preview (new draft or editor)
  makes the canvas the orbit surface, so a background press is a no-op; footer cancel,
  Escape and the timeline are the exits. New extrude/revolve drafts open on the model
  with the preview; the camera frames the resolved sketch plane and preview obliquely
  (`Viewport.frameDraft`, derived from the plane frame so an inclined face is readable),
  once per draft/editor — value drags never re-frame. `look at sketch` in the model
  foot turns the camera normal to the plane but stays in the model; `fit` returns to
  the same oblique drafting view while the draft is open. The form's profile row is a
  real model pick for a new extrude draft and a revolve draft/editor: `pick` / `done`,
  a click projected onto the resolved plane, plain toggle, Shift add, empty click a
  no-op, Enter `done`, Escape exits the pick first, Delete clears the set
  (`Viewport.setProfilePick`, `regionAtPoint`). While picking, all regions are
  washed (selected highlighter, the rest quiet, voids fainter), the face under
  the cursor is emphasized, the model form offers `all` / `voids`, box/lasso
  select regions in bulk on the plane, and the preview dims so the plane is
  readable. The model tool row shows `profiles · click a
  region` and a quiet `done` while picking. The axis row is a model point pick
  (`revolveAxisAtPoint`: nearest sketch line / X/Y reference), and its
  candidates get the highlighter block + ink (`data-sketch-axis-candidates`) and
  the chosen axis is an infinite dashed highlighter+ink line
  (`data-draft-axis`), and a partial angle draws the end profile/arc
  (`data-revolve-end`). The profile and axis picks never leave the model for the
  sketch stage; the sketch region panel/profile mode and its marquee are removed.
  A blind, one-sided extrude also shows a draggable height arrow
  (`Viewport.setExtrudeHandle`, `data-extrude-handle`): drafts update UI-only,
  editors commit live and `endMerge` on pointer-up; symmetric/through-all and a
  pick mode hide it. The partial-angle arc has the same knob pattern
  (`data-angle-handle`), reusing the `revolve-angle` merge key and `endMerge`. `look at sketch` is a camera preset that uses the plane's +Y as camera up (a
  Z-up normal view is a gimbal pole); `fit`/`frameAll` restores the Z-up convention. While
  that preview owns the canvas, the ordinary tools and filter row are disabled until the
  profile/axis pick is armed; measure and the filter row stay disabled and their
  shortcuts are inert. The draft overlay also draws the sketch's
  fixed X/Y references as quiet dashed lines clipped to the drawn extent, so the
  ±1000 mm construction axes never dominate the model view. A faint plane quad padded
  to that extent marks the draft plane under the fills (`data-draft-plane`); it is
  view-only and disappears with the draft. The popover footer is a
  summary + quiet `cancel` + primary `apply`; `cancel` restores the feature as it was
  when the popover opened. A **new extrude is a UI-only draft** (`extrudeDraft`) started
  from the selected sketch step: it is not written to the document and its `extrude`
  primary stays disabled until at least one profile is picked. The draft's own test ids
  are `extrude-draft-popover`, `extrude-apply` and `extrude-cancel`; existing features
  keep `feature-popover-apply` / `...-cancel`.
- **Input pickers follow `docs/showcase/PICKS.md`.** Three patterns only: model multi
  (faces/edges always live, plain click toggles), sketch regions (profile row `select`
  switches stage) and single candidate (axis/support row + `pick`). Every multi input is
  an `N selected` row plus a scrolling `Kind N · detail · remove` list directly under it,
  **before** the value row. Empty input = `0 selected`, no list, disabled primary. The
  form forces its model family filter (`faces` for shell/offset, `edges` for
  blend/chamfer) and makes the filter row read-only; closing restores `all`. A revolve
  axis is `axis · line N · construction · pick`, never a chip wall: `pick` enters a
  candidate mode (lines + X/Y highlighted, region fills decoration) and Escape exits the
  pick first, then cancels. Lists use `formatLength`/`formatArea`, never raw floats.
- **Creation is contextual, never a header default.** Every gap in the timeline is an
  insert point. The workspace study crosses the pencil arrow on hover or focus and
  keeps an insert cue available on touch. There is a leading gap before the first
  step too; clicking it opens the menu **without moving the cursor**, and its new step
  lands at index 0 (`atStart`). A normal gap selects the step before it. The menu has
  `sketch` and `plane`; `sketch` opens `SupportPopover` (world XY/XZ/YZ, planar faces and existing
  datum planes; primary `new-sketch`) and `plane` opens the datum-plane draft. The new
  step lands **at that gap**, not at the end, and the previous step's sketch overlay is
  suppressed while the draft/support picker is open. `extrude` is not in the insert
  menu: it lives on the selected sketch step. There is no header New Sketch/New Extrude
  button and no implicit XY or first-consumer fallback.
- **Direct dialog leaders** connect body editors to the initiating chip or gap, Extrude/Revolve to a draft or saved timeline drawing, and sketch editors to the first selected element. Keep them attached during dragging, scrolling and sketch navigation. See the placement rules in `docs/showcase/INTERACTION.md` and `docs/showcase/TIMELINE.md`.
- **History workspace target.** Each step reserves a workshop drawing, an
  index/kind, a name, meta and its output chips. Stack two chips vertically. Three or more share a count pill. A soft wash behind the drawing
  fades to paper at every edge. Keep its geometry stable when focused. Select
  a step to render its prefix. Lift the drawing to reorder and show dependency
  feedback at the destination. A separate three-dot control opens the anchored
  step menu. The status line above the strip owns health and view controls.
  The line below it owns feedback. Clicking blank timeline paper returns to the
  full model at the existing scroll position. Endpoint marks still insert.
  The track remains the only horizontal scroll surface. Opening a
  document leaves the cursor empty (`activeFeatureId = null`): the full document
  renders, the track is scrolled to the end, no step is active and no step popover is
  open. Selecting a step is explicit. Escape at rest — with no menu, editor,
  gesture, tool or selection left to cancel — clears the cursor, shows the full document
  and scrolls to the end. A blank timeline click preserves the current scroll position. Multiple bodies, body chips as things, groups and
  the lost-body bottom line are deferred (see `docs/showcase/TIMELINE.md` and PLAN M6).
- **Visibility is a chip affordance, not a footer command.** A datum plane's chip has
  an always-visible eye split control (outline = shown, struck = hidden) with a tooltip;
  the footer no longer has `hide`/`show`. The step still dims when hidden, but the eye is
  the only visibility control. Bodies/sketches get the same chip eye when their
  visibility model lands.
- **The header `clear` is a file reset; `clear sketch` is scoped.** The header action
  keeps the document id/name, drops every history step (the first timeline insert starts the
  first sketch; it is a temporary development shortcut and resets undo). The sketch tool line's quiet
  `clear sketch` (test id `clear-sketch`) only empties the active sketch and keeps the
  history; do not merge the two.
- **A sketch step never owns region editing.** `activeExtrudeFor` returns null for a
  sketch. Select an extrude step to edit its existing regions. In ordinary sketch select
  a region click selects the **profile family** and opens its popover; `extrude…` starts
  the new-extrude draft. It never starts a feature by itself (`SELECTION.md` S1/S4).
  Box/lasso in ordinary select selects geometry/dimensions through the filter; only
  profile mode (a draft or existing extrude editor) marquees regions.
- **The tool options row is contextual and one-at-a-time.** A second row under the tool
  line holds the current tool's options; it collapses for tools with none. Sketch select
  filters are `all/points/curves/dimensions` and gate clicks and normal marquees in
  `SketchCanvas` (a filter turns profile-region fills into decoration; profile mode forces
  `all` for its region marquee). Model select filters are `all/edges/faces` and gate `Viewport.pickCandidatesAt`;
  a filtered-out hit is *blocked* and keeps the selection instead of clearing it. The
  current filter's consequence is a tooltip on the `FILTER` kicker, not inline prose (the
  row said "everything can be picked", which is self-evident and read like a status line).
  A model multi form (shell/offset, blend/chamfer, project) forces its family and makes
  the filter buttons read-only until the form closes; the closed state restores `all`.
  Create tools reuse the same row for their variants (`corner/center/3-point` rect,
  `center/2-/3-point` circle, `3-point/centre/tangent` arc); a variant change cancels
  the in-progress gesture. Bodies wait for multi-body. Do not put filters in the selection
  popover.
- **Box and lasso run on the model too, and they select edges.** The model tool row is
  `select / box / lasso` (`v/b/g` follow the active mode); box is a window selection
  (every projected vertex inside), lasso is crossing (any vertex inside or a segment
  crossing its path). Both select *through* the body, Shift adds, a plain marquee
  replaces, and an empty marquee is a no-op. The marquee is ephemeral UI state drawn over
  the canvas; `Viewport.marqueeResult` projects each edge group's polyline, and the pure
  box/lasso rules live in `src/viewer/marquee.ts` with unit tests. Faces are
  multi-selectable under the `faces` filter (shell/offset/project inputs). Orbit drags
  are disabled while a marquee tool is active (the same
  pointer events would orbit), but the wheel still zooms.
- **Edge picking at a corner is screen-distance deterministic.** `pickCandidatesAt`
  updates the camera's world matrix first (OrbitControls moves it between render frames,
  and a stale matrix made the same pixel resolve to different edges) and sorts every edge
  hit inside the line threshold by cursor distance, with the stable ref key breaking
  ties. Hover and click must agree at a corner; if they do not, the pick is wrong, not a
  test flake.
- **Select Other is a cursor chip, not a cycle-on-click.** `Viewport` returns every
  overlapping candidate (edge, datum, face) with the pick; the chip at the cursor cycles
  them via `cyclePick()`. It is hidden while a fillet/chamfer draft is open. The chip and
  the model tool strip are exempt from the stage-background cancel handler.
- **Selection opens a popover, not a bottom line.** `SelectionPopover` uses the same
  `StagePopover` chrome: kicker/title, selected rows, a `.sc-chip` palette for immediate
  constraints/construction/dimension/trim/fillet, and a footer summary + quiet delete.
  Applied constraints are included as active chips with their constraint id; clicking one
  removes it (this is how H/V, parallel, equal, etc. are released). A constraint that
  would make the sketch inconsistent is shown as a checked **preview** chip but is not
  written to the document; clicking it releases the conflict, and changing selection or
  tool discards it. Its body is
  click-through except for the header and controls, so floating over the sketch does not
  steal point/axis picks. There is no selection card or constraint bar.
- **Dimension and trim are contextual.** The top tool line only holds selection and
  creation modes. A selected line, circle/arc or pair of points/lines exposes the
  dimension chip (and a radius chip for a circle/arc); a selected line, arc or circle exposes trim.
  Selecting a dimension opens the inline editor at its label: value + unit + driving/
  reference, Enter commits, Escape or click outside cancels, no apply/cancel pair. Point
  X/Y uses the same inline shape at the point.
- **Measurements are formatted once, at the point of display.** `core/format.ts` owns
  `formatLength` (readouts: whole millimetres or one decimal) and `formatEditable`
  (fields: up to two decimals, trimmed). The dimension editor keeps the value it
  measured as a **number** and formats it when rendering; formatting it to the two-decimal
  field text and re-formatting that string for the reference readout double-rounds
  (56.2499 → "56.25" → 56.3 while the label shows 56.2). Do not store formatted strings
  in editor state. The e2e regression draws 56.2499 and compares the label and readout.
- **Active-extrude overlay is the used profile, not the whole sketch.** In model mode,
  `modelSketchOverlay` draws and shades only the region loops the active extrude uses
  (outer + holes, hole left open). For an ordinary feature step, construction/unused
  curves and points are hidden until profile-selection mode, where all regions are
  visible. An **open draft** is the exception: it draws all user edges/construction
  (plus points), the fixed X/Y references and the selected fills, because the source
  sketch is the input being judged.
- **Dimension label placement is document state.** Linear labels store `offset` + `along`
  (fraction between the anchors); radial labels store `angle` + `distance` (leader length
  beyond the circle). Schema v4 adds these optional fields; do not reset them on unrelated
  edits.
- **Face sketch supports carry a `TopoRef` and a cached frame.** Schema v5's
  `PlaneRef.kind = "face"` stores the JSON-safe ref plus a deterministic right-handed
  `PlaneFrame` (`frameFromHint`: world X projected into the face plane, fallback cross).
  The worker applies that frame to the local XY extrude solid (`applyMatrix`), and
  `Viewport` applies the same frame to the overlay geometry. Through-all measures the
  body extent along the frame normal, not world Z. Live updates use `stabilizeFrame`:
  when the face normal flips but the plane is parallel, the stored side wins, so a sketch
  never mirrors or reverses its extrude direction. `flip side` in the support popover
  reverses the frame at creation; later updates keep the chosen side.
- **Datum planes are history features, not sketch properties.** Schema v7 adds
  `DatumPlaneFeature` (`type: "datum"`) with an `offset` or `midplane` definition and a
  cached `PlaneFrame`; `PlaneRef.kind = "datum"` points at the feature id and caches the
  label/frame for display. Schema v8 adds `hidden`: a presentation-only flag that skips
  rendering/picking but never suppresses the feature or invalidates the geometry cache.
  The rebuild resolves bases through earlier feature results in
  history order, so dependent sketches/extrudes follow edits. Offset keeps the base axes
  and moves along its normal; midplane requires parallel normals and uses the first's
  axes. `updateSketchFeature`/extrude consumers use the resolved output frame, not the
  cached support frame. Deleting a datum cascades dependent sketches, extrudes and datum
  chains. Renaming one relabels cached supports. Datum quads are ray-picked as
  `BodyPick.kind = "datum"` (with the feature id) and selected from the same support
  popover. Face-backed datum frames are refreshed from the source prefix solid and
  propagated through the datum chain by `refreshDatumFrames`; this is derived state, no
  undo step. The worker resolves stored `TopoRef`s with `resolveRef` (exact roles first,
  then geometric hint fallback) against the source prefix, never the final body.
- **Lost face support is derived input, not document state.** The live effects put
  `faceRefKey(ref)` into `RebuildInputs.lostFaceRefs` when the source feature is missing/
  skipped or the worker says the face was not found. `rebuildDocument` folds those keys
  into its root cache key (so a cached success cannot mask a loss), keeps the cached frame
  in the output, and adds a `support-lost` diagnostic. The timeline shows
  `lost · cached frame` plus reselect/open sketch/revert. `reselect` uses the currently
  picked planar face for a face sketch, or opens the datum editor for a datum base.
  Transient "prefix solid no longer cached" errors must not be treated as lost.
- **Datum/world sketches get a body reference.** A sketch on a world or datum plane has
  no supporting face to project, so `SketchCanvas` draws the B-rep edges of the body in
  the rendered prefix (`mesh.edgePositions`) projected into the sketch frame as faint,
  dotted, non-selectable `bodyReference` lines. This is derived from the selection
  cursor, so suppressed and downstream bodies do not appear; editing the body updates
  it. Face sketches already get the supporting boundary through the live face projection
  and do not duplicate it. Explicit user projections are the separate `project` sketch
  tool: it resolves picked faces/edges against the body at that sketch step and adds them
  as live fixed references, distinct from this automatic supporting boundary.
- **Snapping order is points, then crossings, then lines, then grid.** Every existing
  line is a snap target — ordinary sketch edges, the fixed X/Y axes and projected face
  boundaries. A snapped vertex gets an ordinary `pointOnLine` constraint for every line
  it lies on, not only projected references; at a crossing it attaches to **both** lines
  (two point-on-line constraints) and is fully coincident with the intersection. Snapping
  to an existing point reuses that point id (coincident), including projected points.
  Drawing tools must return early from `onCurvePointerDown` (`tool` is not
  select/dimension/trim) so an existing edge cannot swallow the click before the draft
  starts. Regressions: draw a line onto two rectangle edges with off-grid positions, and
  start a line at a crossing; both endpoints/constraints are asserted in e2e.
- **Projected face boundaries are live fixed references.** Schema v6 adds
  `SketchFeature.projections` (the cached projected loops) and materializes them in
  `Sketch.references` as fixed points/lines with `projectionId`/`referenceLabel`, so
  they solve in group 0 and constraints can target them. Point/line/circle ids are
  deterministic from projection id + loop/index; a topology change keeps the cached
  geometry and marks the projection `stale` instead of silently rewiring constraints.
  The live effect requests the face from the worker's cached prefix solid by `cacheKey`,
  `source` and `role`, so downstream booleans cannot move or split the reference
  outline. Projected points and edges are snap targets and constraint participants;
  snapping a new vertex to a projected edge adds an ordinary `pointOnLine` constraint, so
  the drawn geometry stays attached when the body changes. Projected lines and circles
  start as construction; selecting one can toggle it to a normal profile boundary (it
  stays fixed and derived) or use its source face chip.
- **Circular projected boundaries stay analytic (schema v15).** A sampled world loop
  that is a closed, equidistant polygon becomes one fixed `references.circles` entry
  (a group-0 centre point + fixed radius) instead of dozens of chords, so
  `pointOnCircle` can target it and a drag slides the point around the circle; a
  projection that is elliptical or otherwise non-circular stays a polyline. The
  projection count/topology check counts a circle as one point so live updates keep
  their identities.
- **The `project` sketch tool is an edit, not a history feature.** It switches to the
  model stage with the `all` filter, collects picked faces and edges in
  `ProjectPopover` (plain click toggles, Shift adds), resolves their boundaries against
  the **body at that sketch step** (the last solid result before the sketch, not the
  face's originating feature), projects them into the active sketch's frame, and
  commits one history entry before returning to the sketch. A face becomes closed
  loops; an edge becomes an open path (`kind: "edgeBoundary"`, `edge`, `closed`), and a
  closed circular edge stays an analytic circle. It is distinct from the automatic
  support-face projection: the live support effect matches its projection by
  `faceRefKey(support.ref)`, so a user projection of another face is never overwritten.
  `faceBoundary` chains wire edges by endpoint before returning a loop; never trust
  kernel edge order/orientation or a side face can project as two stray lines.
- **Every projection is live and behaves like sketch geometry.** User projections are
  refreshed on rebuild from the prefix body at their sketch's step (never from a
  downstream or source-only body); a topology change keeps the cached geometry and sets
  `stale`. Projected points/lines/circles are marquee-selectable, participate in
  constraint marks (not only in the solver), snap targets and profiles (when normal), and
  can be dimensioned. A measurement made only of fixed/projected geometry is forced to a
  reference dimension; a free point measured against projected geometry can still drive.
  `circleLike` and the constraint-mark lookup use `allCurves`, not `sketch.curves`, or
  projected circles would render no dimension/mark.
- **Box/lasso selection is a sketch tool, not a pan gesture.** `tool === "box"` uses
  `regionsFullyInside` (fully enclosed); `tool === "lasso"` uses
  `regionsIntersectingPolygon` (touched/crossing, including a freehand loop inside a
  profile's corner). A lasso entirely inside a hole selects the void profile, not the
  parent material. Both select profile regions only, not curves/points. Shift toggles, a
  plain gesture replaces, and an **empty marquee is a no-op** — committing an empty list
  would fall back to auto/largest and look like the wrong profile was selected. Do not
  steal select-drag panning for this.
- **Enter finishes the sketch after a line draft.** The SketchCanvas window listener
  commits a 2+ point draft first; with no draft it calls `onFinishSketch`. Do not add a
  second global Enter handler or it will race the line commit.
- **The active-extrude sketch overlay is a highlighter mark plus ink.** The model view
  draws the source sketch on its plane with a thick highlighter underlay and a dark ink
  centerline (`Viewport.setSketchOverlay`, `Line2` because WebGL ignores
  `LineBasicMaterial.linewidth`). Highlighter alone was unreadable over the body; keep
  the centerline. Construction is dashed. It is depth-tested in world space: the body
  occludes it when the plane is inside or behind the body, and `polygonOffset` keeps it
  from z-fighting the face it sits on. Do not switch it back to `depthTest:false`; that
  made a bottom sketch draw over the body from every angle. It does not participate in
  picking and is hidden in sketch mode/suppressed sketches.
- Every new constraint type also needs a row in `core/sketch/drag.ts`: arc equal-radius,
  point-on-circle, point-line distance, angle, tangent, symmetric, and fixed points (which
  are omitted from the parameter vector). If it is missing, the solver still cleans up,
  but the drag visibly fights the constraint.
- **Never pin the dragged point at the cursor.** Any off-manifold target (a circle, an
  angled line) makes the constraint system `INCONSISTENT`. `solveDrag()` instead projects
  the cursor delta onto the constraint tangent space (`core/sketch/drag.ts`), applies it
  to all points, and lets the solver clean up the second-order error. A fully constrained
  sketch legitimately returns `null` (no movement).
- Profile extraction is currently "the largest closed region" where a region is a line
  loop **or** a circle. Every other closed region strictly inside it becomes a hole,
  except loops that share edges with the outer (those are subdivisions, not holes).
  Construction geometry is excluded. One nesting level only (an island inside a hole is
  ignored). Two disjoint loops → the larger wins. Explicit region selection is M2; do not
  pretend this is general.
- The kernel validates hole clearances. A hole that crosses the boundary is reported as an
  error (and the last good mesh stays visible), not silently dropped.
- Build faces with `addHoles(face(outer), holes)`, **not** `face(outer, holes)`. The
  latter silently returns the wrong solid when a circular outer has a line-loop hole.
- The `slvs` npm package has no `latest` dist-tag. Use `slvs@stable`.
- The solver chunk is ~8 MB (~1.6 MB gzip) because the WASM is inlined. It is lazy-loaded
  by `core/sketch/solver.ts`; never import it from the entry chunk.
- OCCT **silently returns the wrong solid** when a hole crosses the outer boundary (it
  keeps the hole's cylinder). Validate profiles in the worker before building.
- Fillets are the most fragile OCCT operation. Always handle failure as a normal result.
- Curved faces are **not** valid sketch supports in v1 (planar faces only). Say so in
  the UI instead of failing weirdly.
- The kernel is a worker: send typed arrays with `transfer`, and never send a `Shape`.

## Working style

- One milestone task at a time. Keep changes reviewable.
- Add a test with every behaviour change in `core/`. Kernel tests assert numbers
  (volume, bbox, face count), not snapshots.
- If you change a design decision, update `docs/ARCHITECTURE.md` and add an ADR.
- Remove delivered tasks from `docs/NEXT_STEPS.md` and their open trials from `docs/MILESTONE_TRIALS.md`. Change `docs/PLAN.md` when milestone scope or status changes. Record significant design decisions in an ADR.
- Ask before adding a dependency over ~100 kB, a second kernel, or a second solver.
