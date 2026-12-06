# Shipped milestone history

Reference for past implementation decisions, acceptance tests and migration details. For current priorities, open the [milestones](PLAN.md) or [next steps](NEXT_STEPS.md).

## M0 — Skeleton

**Status** — Complete

- [x] Vite + React + TS (`strict`, `noUncheckedIndexedAccess`), ESLint, Prettier
- [x] Vitest + one real test suite; Playwright e2e with a web server
- [x] Folder structure from `AGENTS.md`
- [x] App shell: toolbar, sketch panel, viewport, viewport overlays
- [x] three.js viewport: Z-up camera, orbit/pan/zoom, grid, axes, framing
- [x] `npm run verify` green; GitHub Actions for verify + e2e
- [x] GPL-3.0 LICENSE, `.nvmrc`, first commit

## Technical spikes

**Status** — Complete

- [x] **Solver A**: `slvs` in the browser, constrained rectangle + hole, drag at pointer
      rate. Findings: group 0 = fixed reference geometry, `dof - 6`, normals must be in
      group 0, infeasible drags are `INCONSISTENT`.
- [x] **Kernel B**: `brepjs`/`occt-wasm` in a worker, extrude with a hole, transferred
      typed arrays, exact volume. Findings: use `wireLoop` → `face` → `extrude`; validate
      holes that cross the boundary (OCCT silently returns the hole cylinder).
- [x] Wire it together: sketch edit → debounced rebuild → 3D update, with stats on screen.

## M1 — The real sketcher

**Status** — Complete

The most UX-sensitive milestone: solver, drawing loop, selection, dimensions, arcs and
the full constraint set.

- [x] Tools: line (chain), rectangle, circle, three-point arc; select mode; grid + point
      snapping; automatic coincident endpoints (shared points) and horizontal/vertical
      constraints
- [x] **Drag projection**: cursor delta projected onto the constraint tangent space
      (analytic Jacobian + weighted Kaczmarz), so points slide along circles and angled
      lines. A fully constrained sketch refuses to move.
- [x] Undo/redo with gesture grouping; DOF readout and fully-constrained colouring;
      conflict display
- [x] Sketch origin as a group-0 fixed entity; construction geometry
- [x] Zoom (wheel), pan (middle/right, or select-drag on empty space), double-click fit
- [x] Drag primitives: points, whole lines (both endpoints), circles (grab offset, radius
      fixed), arcs (centre + endpoints); 3 px threshold so a click does not nudge them
- [x] Keyboard: `V/L/R/C/A/D`, `Esc`, `Cmd/Ctrl+Z`, `Shift+Cmd/Ctrl+Z`
- [x] **Selection + deletion**: click curves/points, delete, multi-select, then entity
      property panel. Selection is ephemeral UI state; deletion is a pure sketch edit in
      `core/sketch/edit.ts` and is covered by unit + e2e tests.
- [x] **Dimension tool**: click two points, a point + line, two lines, or a circle/arc →
      place the dimension; inline edit/delete and draggable labels; driving vs reference.
- [x] Reposition an existing dimension label (drag; one undo entry per gesture)
- [x] Angular, point-to-line, radius and point-to-point dimensions
- [x] **Constraint chips**: parallel, perpendicular, equal, point-on-line, point-on-circle,
      tangent, symmetric, midpoint, coincident, fix, horizontal/vertical, plus construction
      geometry, applied from the selection popover and drawn with the mark grammar in
      `CONSTRAINTS.md` (glyphs, badges, connectors and axes, not a floating constraint bar)
- [x] Angle, tangent and symmetric constraints; radius as a dimension. Two-edge
      symmetry selects two opposite edges plus an axis (a reference line wins, otherwise
      the last selected line) and adds both endpoint-pair symmetric constraints in one
      action — the rectangle-about-a-centreline workflow.
- [x] Midpoint constraint UI (point + line → at midpoint); point-on-circle
- [x] A real "fix point" constraint (lock the point where it is dragged)
- [x] Coincident constraint action for points that are near but not identical (drawing
      still snaps exact/shared points)
- [x] Arc tool (three-point) + a parametric corner fillet, plus exact line/arc loops in
      profile extraction (`ProfileLoop.kind = "path"`, OCCT `threePointArc` edges). A corner
      still used by construction geometry or an anchor is kept as a construction point
      on both trimmed lines' infinite lines, so the diagonal and origin coincidence
      survive the fillet
- [x] Selectable fixed **origin and X/Y axes**; constrain/dimension to them (coincident,
      point-on-line, parallel/perpendicular, point-line distance, angle)
- [x] Exact X/Y coordinate editing for a selected point (same constrained projection as
      dragging); a fully constrained point refuses the edit

**Acceptance criterion** — you can draw a rectangle from scratch, dimension it with real dimension
annotations, drag it, see it become fully constrained, delete an entity, then undo
everything back to empty. You can also draw an arc, fillet a corner, dimension an angle,
a point-to-line distance, or a radius, and drag any dimension label. (The conflict state
is still only reachable through inconsistent edits, not through a "break this
constraint" interaction.)

The old M1 list also had `core/doc` and "move the sketch into the document store". Those
are prerequisites for history, not sketcher UX, and only make sense once features and
rebuild exist; they are tracked at the top of M3.

## M2 — Profiles and solids

**Status** — Complete

- [x] Worker client + protocol, init handshake, latest-wins rebuilds
- [x] Extrude evaluator: polygon/circle loops → wire → face → solid, with validation
- [x] Tessellation via `toBufferGeometryData` / `meshEdges`, transferred to the main thread
- [x] Shaded solid + dark B-rep edges, Z-up, auto-framing
- [x] `core/sketch/loops.ts`: graph → simple cycles → face filtering (a cycle containing
      a smaller cycle that shares an edge is a subdivision, not a face) → containment tree
      (even depth material, odd depth holes) → selectable regions, with tests
- [x] Profile picking in the sketch UI: translucent fills with holes and void profiles;
      click/Shift-click selects the profile family and opens its popover, with
      **All / Voids / Auto**; `extrude…` starts the draft. A later SELECTION.md pass
      moved the same helpers into that popover.
- [x] `regionId = hash(sorted outer + direct-hole curve ids)`; stable across dimension
      edits and invalidated when a boundary changes
- [x] Whole curves keep their region identity when a solver adjustment moves an
      intersection within endpoint tolerance. Opening a pre-v17 document translates
      the former split-piece hashes. The five-slot grille regression covers save/reopen.
- [x] Multiple regions per extrude. The worker extrudes each region and fuses the solids
      (`fuseAll`), so disjoint regions become one body
- [x] Deeper nesting: a hole can contain an island, which is a separate depth-2 region
- [x] Split curves at intersections / trim while sketching — implemented in M2.6
- [x] Full planar face traversal: the arrangement splits lines/arcs at crossings,
      T-junctions and circle intersections; a half-edge walk extracts faces that share an
      edge. A circle crossed by a line/arc is converted into arcs, so a chord through a
      hole yields two plate faces and two half-disks.
- [x] Rebuild goldens: representative profiles assert bbox and face count, not just volume;
      `BodyStats.bounds` comes from the tessellated mesh, so curved goldens round
- [x] Face/edge picking + hover/selection highlight: raycast `faceGroups`/`edgeGroups`,
      edge-priority picking, highlighter overlays, and an ephemeral `BodyPick` readout

**Acceptance criterion** — you can draw an arbitrary multi-region sketch, select one or more profiles
(including holes and islands), choose `extrude…` in the profile popover, and fuse them
with exact volume. Auto still means the largest material region; M2.6 adds split/trim.

The 3D view picks faces and edges with hover/selection highlights;
the profile path handles crossings, T-junctions, holes, void profiles, circle splitting,
and trim. The reported circle-through-hole part is a unit fixture and an e2e regression.

## M2.5 — UI foundations: paper/ink visual system

**Status** — Complete

Use `docs/mockups/` as the design target without importing it into `src/`. This is a
visual and interaction-layer pass only; it must not invent history steps, support pickers,
exports or file screens before their models exist.

- [x] Theme tokens and typography from the mockups: paper/ink day and night palettes,
      one highlighter colour (yellow/pink/blue/green), persisted in `localStorage`
- [x] App header: document identity, current mode/action, solver/kernel health, theme
      and highlighter controls; keep the current extrude/undo/redo controls
- [x] Restyle the timeline as the primary structure, but keep only the two real steps
      (Sketch 1 → Extrude 1); no fake feature cards or rollback states
- [x] Sketch canvas palette: ink geometry, highlighter selection/current state, themed
      grid, dimensions, constraint marks, snap/hover, construction/reference styling
- [x] Panels and controls: tool strip, selection/dimension inspector, DOF/status line,
      region panel, dimension editor, viewport stats/messages — thin rules over boxes
- [x] Viewer theme: background, grid, lights, body material and B-rep edges for day/night
      (the mockup's technical-drawing look is a later refinement, not required here)
- [x] Preserve all existing `data-testid`s and behaviour; add a theme e2e smoke test
- [x] Keep `docs/mockups/` static: do not import its CSS/JS, do not wire it into `src/`

The current loop is coherent in day and night, the choices persist, and no
placeholder history/support/export UI was added. The mockups' technical-drawing model
refinement stays deferred.

**Acceptance criterion** — the current sketch → model loop is visually coherent with the mockups in
both day and night, the theme/highlighter choices survive reload, and no placeholder
history/support/export UI has been added.

## M2.6 — Split at intersections / trim

**Status** — Complete

The profile-correctness gap this closed: intersecting segments without a shared endpoint
did not split the graph.

- [x] Planar arrangement: split line/arc segments at intersections, create real vertices,
      and rebuild adjacency from the split segments
- [x] Trim tool: remove the clicked segment between intersections/boundaries, with undo
- [x] Region extraction: crossing diagonals become real faces (four faces for two
      diagonals), and trim/curve splits invalidate the right regions
- [x] Tests: split line/line and line/arc; trim while preserving constraints where
      possible; crossing-diagonal face/area cases; e2e trim + extrude
- [x] Keep construction geometry excluded, and do not silently drop constraints: mark
      or remove them explicitly when a split changes the geometry

`planarArrangement` is non-destructive and region extraction consumes it;
trim materializes only the cuts it keeps, remaps h/v, parallel/perpendicular, angle,
point-on-line/circle, tangent and diameter constraints where the kept geometry still
supports them, and reports any constraint it had to remove. Trimming a circle between two crossings retains one exact arc and its diameter.

## M2.7 — Standalone sketch points

**Status** — Complete

Points already exist as curve endpoints, circle/arc centres, fillet tangent points and
the fixed origin. This slice exposes a point entity the user can place and constrain on
its own. Standalone points are construction/reference geometry: they never form a
profile by themselves.

- [x] Point tool: click to place a point, with grid/point snapping and undo; `P` shortcut
- [x] Select, drag, constrain and dimension a standalone point (the existing point paths
      already support this once it is in `sketch.points`)
- [x] Distinct hollow point styling and a point property readout (label + X/Y editor)
- [x] Tests: create, prune/delete survival, JSON persistence, no-profile behaviour and an
      e2e placement/select/undo smoke test
- [x] Do not include standalone points in `regionsFromSketch` or profile loops

`SketchPoint.standalone` (schema v2) marks a user-placed point so
`deleteEntities`/`pruneSketch` keep it even though no curve refers to it. It is a normal
solver point, so drag/constrain/dimension/X/Y editing all reuse the existing paths.

**Acceptance criterion** — you can place two free points, dimension the distance between them, drag
one, and undo the whole gesture without affecting any profile.

## M2.8 — Design fidelity

**Status** — Complete

The app must look and read like the studies before more feature chrome lands. The mockup
HTML is illustrative; the **Design contract** above is the requirement. This pass covers
the shell (header, stage foot, timeline) first, then the sketch view controls.

### Shell and typography

- [x] Typography tokens from `docs/mockups/TYPOGRAPHY.md` in `src/app/app.css`; the
      shell uses Instrument Lettering for names, sans controls and monospaced values
- [x] Header: filename + appearance, not a brand toolbar or creation buttons; solver/
      kernel health moved to the stage status line and the extrude parameters to the
      feature popover
- [x] Stage foot: body/solver health on the left, view controls on the right; removed the
      floating stats/health clutter
- [x] The workshop timeline gives each step a fixed drawing slot, number/kind, name,
      metadata and output row. Selecting a step rebuilds its prefix. Blank paper clears
      the cursor in place. Pencil arrows and both endpoint inserts open anchored menus.
      Lift the drawing to reorder at a valid gap. Blocked drops name their dependency.
      Suppress and cascade delete live in the three-dot step menu.
      [Timeline contract](showcase/TIMELINE.md)
- [x] The original detail row shipped with a readout and actions; feature/tool parameters live in one
      draggable stage popover (design rule 6), with a summary + `cancel`/`apply` footer.
- [x] Applied constraints appear as active selection chips; clicking one removes it
      (including H/V). Clicking a filled region selects the profile family and opens its
      popover; it never starts an extrude draft by itself (`SELECTION.md` S1/S4).
- [x] Finish the interaction contract on the sketch side: the selection popover replaces
      the selection card + constraint bar; X/Y is an inline editor at the point; a
      dimension value is an inline editor with unit and driving/reference; the fillet is
      an operation popover; dimension and trim are contextual selection chips, not top
      tools. The selection popover body is click-through except for its controls.
- [x] Error state in the timeline: ink + dotted rule + “!”, no red
- [x] Model stage: clean paper drawing, no ground-grid wallpaper; quiet body fill and
      thin B-rep edges in both themes
- [x] Sketch tool line as words + shortcuts (not an icon toolbar); DOF in the stage foot
- [x] Contextual selection popover replacing the study-02 line; its body is pointer-
      through except for the controls
- [x] Extend `check-typography.mjs` to audit `src/app/app.css` as well as the mockups;
      `npm run check:typography` is part of `npm run verify`
- [x] Error styling everywhere: `--danger` is ink in both themes, with dotted rules for
      error text; no red error remains in the app. Removed material is the separate cut-red
      material signal from `BOOLEANS.md`, never an error style.
- [x] Header filename opens the Document menu with recent browser files, editable downloads, solid export and explicit copy or replacement on import ([ADR 0012](decisions/0012-document-menu.md))

### Sketch view controls

The sketch interaction and typography targets for this pass.

- [x] Grid step adapts to the zoom using a nice 1/2/5 × 10ⁿ sequence; the user can enter
      any spacing in mm. Major lines every five cells; the grid disappears when a manual
      step is too dense
- [x] Visual scale bar showing one grid cell next to the numeric step
- [x] Snap on/off independent of grid visibility (the grid stays as a reference)
- [x] Zoom menu: 50% / 100% / 200% / fit (100% is the fit scale; wheel zoom and
      double-click fit remain)
- [x] Contextual selection popover from study 02 instead of a floating card;
      pointer-through except for its controls
- [x] Tool line as words + shortcuts in sketch mode, not a permanent icon toolbar
- [x] `Enter` finishes the active sketch once any draft line is committed; the header
      action remains the explicit primary

The shell, adaptive grid, scale bar, zoom menu, selection line, no-red errors,
typography audit, Enter-to-finish and the filename file menu are in.

## M2.9 — Sketch selection tools

**Status** — Complete

Box and lasso selection make multi-object selection and bulk deletes practical.
The profile-region-only marquee from M2.9 was superseded by
[`SELECTION.md`](showcase/SELECTION.md) §3: in normal sketch select the marquee
selects geometry and dimensions through the filter; only profile mode (an extrude
draft/editor) marquees regions.

- [x] Rectangular select in normal sketch select: geometry/dimensions fully inside
      through the current filter; Shift toggles, non-additive replaces, Escape clears.
      Profile mode keeps the region marquee.
- [x] Draw the marquee in ink with a highlighter wash; it is ephemeral UI state, never in
      the document or undo history
- [x] Selection semantics: **box = fully inside**; **lasso = touched/crossing**; an empty
      marquee is a **no-op**; references are click-only
- [x] Lasso selection (`G`) after the rectangular tool, sharing the same selection model;
      freehand polygon, Shift/replace behaviour
- [x] Tests: pure box/lasso cases plus e2e marquee + Backspace, profile marquee, and
      mixed geometry/dimension delete

## M3 — History

**Status** — Complete

- [x] `core/doc`: feature/document schema (`Doc`, `schemaVersion`, ids, migrations) and
      the sketch in the document store rather than component state; schema v4 adds
      optional dimension label placement (`along` for linear, `distance` for radial);
      schema v5 adds planar face supports (`TopoRef` + cached `PlaneFrame`)
- [x] `core/rebuild`: ordered evaluation, per-feature status, prefix cache, generation
      counters, cancellation of stale results, and the worker solid cache
- [x] Feature tree UI: select, rename, create (insert-gap menu), reorder (lift the drawing),
      suppress, delete
- [x] Drags freeze the support geometry consistently: a point or line snapped to a box
      slides along the box edge and leaves the box alone (`frozenSupportPoints` follows
      point-on-line/circle support through the connected curve network). Whole-line drags
      also preserve the current direction with a temporary angle row. Regressions:
      unconstrained box + snapped line; drag the whole line and a single endpoint, assert
      the box is unchanged (and the line's slope is held for the whole-line drag).
- [x] Scrub by selecting a step: the stage renders the prefix through the active step and
      later steps are paused/dimmed. There is no separate roll-back/roll-forward control;
      opening a document leaves no step selected (full document, track at the end). Clicking
      unused timeline paper clears the cursor in place, restores the full document and
      hides step controls. Escape at rest also returns the track to the end.
- [x] Header `clear` is a development reset of the whole file: same document id/name,
      all steps removed (the first insert opens sketch creation), undo history
      reset. The sketch tool line has a scoped `clear sketch` that only empties the
      active sketch.
- [x] The lower status line shows autosave, diagnostics and lost-support recovery.
      Sketch, datum and body output chips have visibility eyes. Referencing steps share the body creator’s visibility.
      Selected sketches offer extrude and revolve shortcuts, and solid features can reopen their source sketch.
      The step menu owns suppress and delete. Selecting a step opens its editor,
      double-click renames it and profile selection lives in the feature popover.
- [x] Visible sketches expose profiles in the normal 3D view, including multi-region input to extrude and revolve.
- [x] The active extrude's source sketch is rendered on its plane in the model view
      (thick highlighter underlay + ink centerline over the body), showing only the
      profile loops that extrude uses and shading them with holes left open; all regions
      remain visible in profile-selection mode
- [x] Feature edit in the draggable popover: height (slider + free-form), symmetric,
      operation, end; the detail line stays a summary
- [x] Feature creation is contextual: the insert gap in the timeline opens an explicit
      support popover; `extrude` on a selected sketch starts a draft with no profile
      selected and only creates the feature after profiles and parameters are applied.
      New sketches/planes insert after the selected step and clear that step's special
      overlay while the draft/support picker is open.
- [x] A polygon crossing the example plate/hole keeps every region selectable and the
      hole as a void profile (unit + e2e regression)
- [x] A sketch can feed several extrudes with independent region selections; when the
      sketch step is active and more than one active extrude consumes it, region fills
      are read-only so the picker cannot silently edit the first consumer
- [x] Feature deletion cascades a sketch’s dependent extrudes; reorder rejects an
      extrude before its sketch; both are undoable
- [x] Rebuild-on-edit with stale-while-rebuilding/latest-wins rendering and per-feature
      status/diagnostics; the active feature’s messages appear in the detail line
- [x] Error states in the tree (status, dotted rule, “!”) plus clickable selection
- [x] Persistence: autosave, migrations, `.cad` download/open/rename/new
- [x] Local file index from mockup 07: filename menu, local list with steps/modified
      time, make a copy, rename, new file, open `.cad`, download, two-step delete;
      the built-in example has a stable document id so reloading updates one entry
- [x] Cut/join extrudes and a saved multi-feature rebuild
- [x] Extrude end conditions: blind, through-all (cuts) and symmetric/two-sided;
      up-to-face remains M4
- [x] Extrude intersect — the fourth operation; contract in
      `docs/showcase/BOOLEANS.md` (cut is red, intersect is ghost)
- [x] First TopoRef plumbing: worker `assignRoles` + `captureHint`/`createRef` on the
      final body, carried through `FaceGroup`/`BodyPick` as JSON-safe refs
- [x] Evolution-based `updateRoles` across fuse/cut; the worker keeps a role table per
      prefix solid alongside the solid cache
- [x] Store `TopoRef`s on features (`PlaneRef.kind = "face"`, face supports); the first
      face-support slice landed in M4
- [x] Rebuild test: edit the first sketch, assert downstream volume changes and undo
      restores it

**Acceptance criterion** — a two-feature part survives an edit to the first sketch, save/reload, and
undo/redo — with correct geometry every time.

The e2e suite edits the first sketch in a six-feature part, asserts the downstream
solid changes, undoes it, reopens the autosaved part, downloads/opens `.cad`, reorders,
suppresses, deletes and rolls back, and lists/copies/reopens local files. Role tables are
propagated through joins/cuts with `updateRoles`; face refs now live on sketch supports and
on fillet, chamfer, shell and offset-face features.

## M3 follow-up — Browser layout and rebuild inspection

- Fit the document and example menus, sketch tool rows, feature editors and timeline within phone and tablet viewports. Chromium exercises the same edit in portrait, landscape and at desktop size.
- The model status line opens per-step history and solid timings with cache hits. The [Wristle benchmark](TESTING.md#per-step-rebuild-timings) reads the same table after opening the example and after editing the switch surround.

## M4 — Sketch supports: datum planes and faces

### Datum planes

- `DatumPlaneFeature` in the document (a history step, no body):
      offset from one support, midplane between two parallel supports, signed angle about a datum axis, or a plane through three ordered datum points.
      Distance is a number until M7 expressions.
- Resolve offset: origin = base origin + base normal × distance; keep the base frame's
      axes. `base` can be a world plane, a face, or another datum plane (chains).
- Resolve midplane: both bases must be parallel; origin = midpoint, axes from the
      first. Non-parallel bases produce a visible feature error.
- Offset from XY is the "thin air" case. Datum-chain bases follow edits via the
      ordered rebuild.
- Face-backed datum planes (and midplanes) refresh from the source feature's cached
      prefix solid, then propagate through datum chains and dependent sketch snapshots.
- Timeline rows for planes; edit type/bases/distance; suppress/delete cascades through
      dependent sketches, extrudes and datum chains.
- Render planes in 3D (translucent quad + axes), pick them to start a sketch, and hide
      inactive ones while sketching. The model view is hidden in the sketch stage, so
      inactive planes are not shown while sketching.
- Per-datum **visibility** (`hidden`, schema v8) separate from suppression: hidden
      planes stop rendering and picking but still rebuild and remain valid sketch
      supports. The plane chip carries an always-visible eye toggle (outline shown,
      struck hidden); it is the only visibility control, and hidden steps dim without
      extra meta text. Broader annotation and construction visibility controls remain
      the M8 design pass.
- Datum-plane drafts preview the candidate plane in the model view (updated live from
      type/base/distance) while the body is dimmed.
- The chosen sketch support previews its plane on a dimmed body. Lost references
      surface recovery actions.
- Tried XZ, the named Midplane, and a planar plate face on one part. Use one
      support row with Pick. Choose a face in the model or a world plane or named
      datum in the picker. Preview the chosen support and create the step on Sketch.
- The support row implements Pick, face flip and two-level Escape (PICKS §5).
- Datum/world sketches project the rendered prefix body's B-rep edges into the sketch
      frame as faint fixed reference lines, so a plane sketch has a spatial reference to
      the body that exists at that step. Face sketches keep their supporting boundary.
      Explicit user projections (arbitrary edges/faces) remain separate.
- Support details: face role and area, curved-face explanation, and datum definition.

### Sketches on faces

- Slice at sketch plane clips visible reference edges and hatches the material crossed by the sketch. The switch is local to that edit. The datum-plane browser journey draws through the sliced plate and checks that reopening the sketch resets the switch. [Drawing journey](../e2e/support.spec.ts)
- Face → `TopoRef` on selection; `PlaneRef.kind = "face"` (schema v5)
- Deterministic face frame (origin, x-axis) + cached frame fallback
- Sketch on a planar face of a solid; the 2D sketch surface uses the face frame and
      the model overlay/extrude map through it (no 3D camera turn needed)
- Project the supporting face's boundary into the sketch as fixed reference
      geometry, and label it. Projected lines/circles are selectable and constrainable;
      they start as construction, and a selected line/circle can toggle to a normal
      profile boundary (still fixed/derived) or use its `source face` chip. Outlines are
      cached on the sketch feature and re-derived after every rebuild.
- **Analytic projected circles (schema v15):** a sampled circular face boundary is
      stored as one fixed reference circle (centre + radius), not a chord polygon, so a
      point can take `pointOnCircle` and slide around it. Elliptical/non-circular
      projections remain polylines.
- **Live reference geometry**: projected point/line/face outlines store the `TopoRef`
      they came from and are re-derived on every rebuild. The automatic support boundary
      resolves against the source feature's prefix (downstream booleans cannot move or
      split it); user projections resolve against the body at their sketch's step. Both
      keep cached geometry (marked stale) on a topology change.
- Line endpoints snap to circle centres, quadrants and line–circle intersections.
      Circumference snaps create point-on-circle constraints.
- **Line snapping regression:** every existing line is a snap target (ordinary sketch
      edges, the fixed X/Y axes and projected boundaries), with points, crossings, lines
      and the grid in that order. A snapped vertex gets a `pointOnLine` for every line it
      lies on; at a crossing it attaches to both lines, and snapping to an existing point
      reuses that point (coincident). Drawing tools are not intercepted by existing curve
      hit targets. E2E covers off-grid edge snapping and a crossing.
- Projected references participate in the solver as fixed (group-0-like) entities, so
      point-on-line / point-on-point / coincident constraints work against them. Points
      and edges are snap targets; snapping a vertex to a projected edge adds a
      point-on-line constraint so the drawn geometry stays attached.
- `resolveRef` on rebuild: exact → geometric fallback → lost-ref error with
      "reselect". The worker resolves the stored `TopoRef` against the source prefix body;
      the E2E covers a stale role resolved geometrically and a lost face surfacing.
- **Lost-support recovery surface (first slice):** failed face refs are tracked as
      derived `RebuildInputs.lostFaceRefs`, the step shows `lost · cached frame`, and the
      detail offers reselect (pick a face first) / open sketch / revert. Datum bases open
      the datum editor for reselect. Broader recovery flows remain open.
- Handle flipped face normals and sketches created on the "back" of a face. Face
      frames preserve their original side when a live normal flips (up to sign), and the
      support popover has a `flip side` action for a face before creating the sketch.
- Change an existing sketch’s support from its step menu. Preview the local
      geometry on the candidate plane and apply as one undoable edit.
- Extrude to an earlier parallel planar face or datum. The current prefix determines the distance.
- Project arbitrary body **faces and edges** into a sketch with the `project` tool
      (the support boundary above is automatic): picks drive a `ProjectPopover`, the
      result is one sketch edit (one undo entry) with fixed reference loops/open paths,
      and the app returns to the sketch. Faces project as closed loops (analytic circles
      when circular); edges project as open reference paths, with a closed circular edge
      kept analytic. `include 3D`, intersect and project-to-surface are deferred; see M9.
- **Projection parity:** projected points/lines/circles are marquee-selectable,
      render their constraint marks, snap (lines, circles and points), dimension (forced
      to reference when only fixed/projected geometry is measured), and refresh live from
      the body at their sketch's step.
- Topological-naming regression test: change base height, boss on top face follows
- UI: unsupported (curved) face → clear explanation, no broken state
- **First slice landed:** face refs + deterministic cached frame, sketch on a planar
      face, and frame-aware extrude/overlay.
- **Second slice landed:** live projected face-boundary references, cached
      projections with stable identities, solver participation, and source-height
      regression coverage.
- **Datum slice landed:** offset/midplane features with chained bases, timeline
      edit/suppress/delete cascade, datum supports in the sketch picker, dependent
      sketches/extrudes following offset edits, 3D plane quads, and ray-picking a datum
      to start a sketch.
- **Live face-base slice landed:** face-backed datums refresh from the source prefix,
      propagate through datum chains and dependent sketches/extrudes, and follow base
      body edits.
- **Lost-support slice landed:** live face-ref failures mark the step and use the
      cached frame, with reselect/open sketch/revert.
- **Flip/normal slice landed:** live face frames stabilize against the side the sketch
      was created on, and `flip side` lets a face sketch start on the opposite side of the
      face. A base-height edit keeps the flipped frame stable.
- **Resolve/preview slice landed:** `resolveRef` exact + geometric fallback on the
      source prefix, and the support picker previews the chosen plane while dimming the
      body. See M6 for planes through linked datum points.

## M5 — Refinement features

### Sketch refinements (from gap backlog)

- Centre-to-centre sketch slots use two tangent semicircles and parallel sides. One editable diameter drives the width of the Pocket enclosure’s patterned vents.
- Draw a regular polygon from a centre and corner. Equal sides and a construction circle keep the Captive nut plate pocket regular when resized.
- Make circles and arcs concentric by constraining their centres.
- Split a sketch line or arc at a picked point. Both pieces share the endpoint and existing profile selections keep their identity.
- Trim a circle between intersections, retaining the chosen arc and reporting affected dimensions or downstream profiles.
- Chamfer a sketch corner with an editable equal setback. Two construction legs preserve the original intersection and an ordinary line closes the profile.
- Horizontal and vertical alignment for a pair of sketch points. H shares Y, V shares X, and a downstream Hole follows the pair when dragged.
- Collinear constraint. The solver has no collinear primitive, so it maps to
      parallel + point-on-line (a shared endpoint needs only parallel); it is one
      document constraint/chip with solver and drag rows. Covered by unit tests
      (solver, DOF and drag) and the collinear e2e case.
- Sketch-create variants in the tool options row under the tool line (the same row
      as the select filters): corner / center / 3-point rectangle, center / 2-point /
      3-point circle, and 3-point / center / tangent arc. The 3-point rectangle uses
      parallel/perpendicular (it can rotate); the centre arc is CCW from start to end;
      a tangent arc starts at a line endpoint because `slvs` tangency needs a shared
      endpoint.
- **Constraint mark grammar, Phase 1** (`docs/showcase/CONSTRAINTS.md`): a pure
      `src/sketch/constraintMarks.ts` layer draws equal ticks/group order, point-on-object
      rings and normal/radial ticks, the symmetric connector + inward chevrons + active
      axis, coincident ring/dot, midpoint half-dot, fix pin, the perpendicular square
      (falling back to badges + tie), the collinear tie/badge and the tangent diamond/tick.
      H/V/∥/⊥/≡ stay as badges; marks are screen-space and styled quiet / hover /
      selected. A mark is its constraint's handle: hover links the companions and
      participants, click selects the constraint, Backspace/Delete removes it
      (constraint selection is ephemeral). The angle inline editor now shows `°`
      instead of `mm`.

### Model refinement

- Extrude start offset — blind and symmetric extrudes accept a signed displacement along the sketch normal.
- Give the two sides of an extrude independent distances. Keep each side editable in preview and history.
- Fillet (constant radius) on selected edges, with failure handling
      (`filletWithEvolution` so downstream refs survive). Schema v9 `FilletFeature`;
      edges are `EdgeRef` = two adjacent face refs + an edge hint, resolved by their
      shared boundary so a plate resize keeps the fillet. Multi-edge selection in the
      model view (Shift adds/toggles) opens the selection popover; `fillet` starts a
      UI-only draft that previews through the kernel, with radius, removable edges,
      cancel and apply. The worker re-derives face roles geometrically after a fillet
      (OCCT reports an empty evolution) and names the rounds `fillet:round:<i>` so the
      step highlight and downstream refs work. Lost edges / impossible radii are
      visible step errors; the unchanged body stays visible.
- Chamfer (constant distance) on selected edges, sharing the fillet's `EdgeRef`,
      multi-edge selection, preview, live edit, failure handling and role re-derivation.
      Schema v10 adds `ChamferFeature`; the example ships a suppressed `Beveled plate`
      alternative on the same four edges.
- **Shell (open faces)** — schema v11 `ShellFeature` (open-face `TopoRef`s + wall
      thickness). The worker resolves the faces against the prefix, calls
      `shellWithEvolution`, keeps the outer face roles by geometric re-derivation and
      names the generated inner/rim faces under the step (`shell:face:<i>`), so the
      highlight and downstream picks work. A wall thicker than the body can absorb is a
      visible error (OCCT silently returns a larger solid), and the unchanged body stays
      visible. New shells preview through the kernel; editing commits live; cancel
      restores faces and thickness. For a full turn with a planar end disk and a straight
      rim segment, the worker can also offset the original meridian and revolve the
      cavity. Subsequent through-cuts retain their wall clearance, including the
      diagonal slit on the Mitre bishop.
- **Revolve v1** — schema v14 `RevolveFeature` for a closed profile swept around an
      in-plane sketch line or X/Y axis. The profile popover's `revolve…` chip opens a form
      with explicit axis chips or a stage click on a sketch line/X/Y reference (no silent
      default), 1–360° angle, ccw/cw for partial, new/join/cut, live worker preview,
      re-editable history step and cancel/restore.
      Regions must stay on one side of the infinite axis or touch it. The PICKS profile
      list and `axis · line N · construction · pick` candidate mode (with the candidate
      highlight and Escape-first exit) are in. The source sketch supplies the start
      profile overlay, and partial revolves show an end-profile ghost and draggable
      angle arc. Contract: `docs/showcase/REVOLVE.md`
- **Feature drafts open on the model**. Extrude and revolve drafts and editors
      show the read-only source sketch on its plane alongside the preview. Profile
      click/box/lasso and in-plane axis picking stay on the model. `look at sketch`
      turns the camera normal to the plane, and `fit` restores the oblique draft view.
      A one-sided blind extrude has a draggable height arrow, and a partial revolve
      has a draggable angle handle. See the [draft-view contract](showcase/DRAFT_VIEW.md).
- **Offset Faces v1 (planar + full cylinders)** — schema v12 `OffsetFaceFeature`
      with face refs and a signed distance (schema v13 adds the face-hint radius/
      radial-sign data used by the cylindrical readout). The planar path sweeps planar
      faces with parallel normals and neighbours the sweep preserves; the cylindrical path
      moves one full 360° hole/boss wall with a concentric cylinder/tube boolean (through
      holes only). The popover shows `Ø old → new`, the draft previews live with true
      added/removed boolean-difference meshes over a faint ghost of the pre-offset body,
      apply inserts a history step, edit commits live and cancel restores the baseline.
      Roles carry through, and the kernel merges same-domain faces so a cube
      keeps six faces and a plate keeps its wall/hole faces. Partial cylinders, blind holes,
      non-parallel sets and no-op results are visible errors.
      Design: `docs/showcase/OFFSET_FACES.md` + `offset-faces.html`; decision:
      [ADR-0006](decisions/0006-offset-faces.md)
- **Offset Faces v1.5** — planar moves with supported slanted walls, blind cylinders
      with planar bottoms, partial cylinders with planar radial caps, and a normal arrow
      with a dashed source-face boundary.
- **Adjacent planar offsets and patterned cylindrical walls.** Select multiple
      distinct supporting planes or complete cylindrical walls on the same body.
      Shared corners rebuild and blind wells retain their floors.
- **Complete faces on turned parts.** Offset the exact line/arc section of a
      full revolve and replay subsequent extrude cuts and joins. Covers the bishop's foot,
      collar and crown tip. See the [example face audit](OFFSET_FACE_AUDIT.md).
- **Straight and curved walls on extruded parts.** Offset a single wall in a
      line/arc outline and preserve the contact angles at its joins. Later extrude cuts
      and joins replay. The radio cabinet, grille slots and chair runner have volume checks.
- Selection UX: box and lasso select model edges, hover prehighlight, selection
      filters, and Select Other for cycling overlapping picks. Box = every projected
      vertex inside (window), lasso = touched/crossed; both select through the body,
      Shift adds, an empty marquee is a no-op, and the same jobs feed the fillet/chamfer
      set. Faces are a second multi-set: Shift-click and the marquee under the `faces`
      filter collect them, the face popover offers `new sketch` / `offset face…` /
      `shell…`, and a plain pick replaces the other kind. Edge-chain selection is still
      open.
- **Selection contract** (`docs/showcase/SELECTION.md`): click selects and feature
      chips start operations. A profile has its own popover (`all / voids / auto`,
      `extrude…`, `revolve…`, `clear`); a face offers `new sketch` / `offset face…` /
      `shell…` and never extrude; edges keep `fillet…` / `chamfer…`. Normal sketch
      marquees select geometry/dimensions through the filter; only profile mode marquees
      regions. Geometry + dimensions mix,
      delete spans the allowed pair in one undo, and a selected dimension can open its
      editor from the popover. Reference geometry stays click-only and model Delete stays
      a no-op.
- **Tool options row** (design: `docs/showcase/select.html` and `select-model.html`;
      `TIMELINE.md`): a second row under the tool line that follows the *tool*, not the
      mode. One filter at a time (no multi-select), and the row collapses for tools with
      no options. Sketch create tools use the same row for their variants (corner/center/
      3-point rectangle, center/2-/3-point circle, 3-point/centre/tangent arc). Sketch
      select gets `all / points / curves / dimensions` (hit-testing is gated;
      region/profile hit targets only answer under `all`). Model select gets
      `all / edges / faces`; a filtered-out hit is blocked rather than clearing the
      selection. Select Other shows the overlapping edge/face candidates at the cursor
      and cycles them on click. **Bodies wait for multi-body**. Sketch create variants
      (`rect`/`circle`/`arc`) are in this same row. Do not bolt filters into the
      selection popover.
- **Feature form inputs** (`docs/showcase/PICKS.md`): blends force the `edges`
      filter (read-only) and restore `all` on close; Select Other is hidden while a form
      is picking. Extrude/revolve list their profiles above the value; revolve has the
      `select` row and `axis · line N · construction · pick` candidate mode instead of the
      axis chip wall. Offset/shell/blend put their input row + list above the value, use
      `N selected`, `value · input` summaries and a scrolling list. Selection rows use
      ordinals (`Line 1`, `Face 1`).
- **Browser test architecture** (`docs/TESTING.md`): area-split specs with shared
      helpers in `e2e/support/`, one `resetExample` setup per test, fail-fast default,
      4 local workers (~1.2 min for the whole suite), the example's metrics in one
      module, and authoritative `data-*` readouts instead of guessed pixel state.
      New ephemeral modes go into the shared reset, not individual tests. Blends live in
      `blends.spec.ts`.
- Interactive [model orientation and guides study](showcase/orientation.html) covering cube snaps, free and upright orbit, world references, guide surfaces and hiding the widget.
- The model viewport has a camera-synchronised cube, explicit plane and isometric views, continuous Upright and Free orbit, and optional origin, world planes, grid and checkerboard. View options groups Orbit, Projection, Display and Guides. The widget hides and restores in the top-right.
- Orthographic and Perspective share framing at the orbit target. Projection changes preserve selection and the active feature preview. Navigation preferences persist across documents. [Camera decision](decisions/0008-model-navigation.md)
- Look at a selected planar face, visible sketch profile or datum on the model stage. Frame selection beside Fit centers the selected faces, edges, profiles or datum and sets the orbit pivot. Display → Body edges toggles the ink outlines.
- Section view in View options starts from a world plane, named datum or selected planar face. Offset and flip expose a hatched cut through the visible bodies. Hidden and isolated parts follow the same rules as ordinary model picking. Exports retain the complete chosen solids.
- Feature selection highlights the geometry that feature created (mockup 03:
      selecting the gusset extrude washes the gusset, not the whole body). Extrude
      steps wash the faces whose `TopoRef.source` is that feature; a join/cut therefore
      shows only the faces it added.
- Measure tool (distance, angle, radius, area, perimeter, centre of mass). `m` or the
      model tool row opens a mode; up to two face/edge targets are measured exactly in the
      worker by the rendered prefix's cacheKey (body properties with no target, face
      area/perimeter, edge length/circular radius, two-target minimum distance and face/
      line angle). The popover is the readout; drawing the measurements *on* the model as
      annotations (mockup 03) is still open.
- **Measure by selecting in the model.** A face shows area and all-wire
      perimeter. An edge shows length, plus radius and diameter for a circle or arc.
      The selection popover keeps its feature actions available.
- Two selected edges or faces show their exact minimum distance at the displayed
      history step. Two straight edges or planar faces also show the angle. Two
      complete circular rims show rim clearance and centre distance separately.
      Clearing or replacing a selection clears or replaces its measurements.
- Shell recovery marks unresolved opening faces in their rows, supports reselecting
      a replacement on the model and restores the original inputs on Cancel.
- Repair lost fillet/chamfer edges individually on the input body.
- Replace a lost offset face on the input body. Apply rebuilds with the original
      signed distance and the other faces. Cancel restores the original selections.
      Keep the other selected inputs and the feature parameters when reselecting.
- Body health line: `1 body · 1 shell · valid B-rep`, alongside the volume and
      triangle readouts (mockup 03/05). The worker reports `bodies`, `shells` and BRepCheck
      `valid`; the foot's `body-health` readout exposes them. No raw open-edge count: seam
      edges would be misreported (see AGENTS).
- Export STL + STEP from the worker, derived from the current rebuild state (not a
      frozen mesh). The file menu exports the last successful solid of the rendered
      prefix by its `cacheKey`: binary STL (same 0.05 tolerance as the stage, so the
      triangle count matches the stats) and STEP (`ISO-10303-21;`). Disabled when the
      cursor has no body; a cleared prefix cache is a visible error.
- Export page (mockup 05): visible model, B-rep validity and shell count,
      units/scale/triangles/file size, fixed build-volume fit, and STL/STEP actions.
      Binary STL size is exact (`84 + 50 × triangles`). Opening export dismisses live
      editors/drafts and stage selection, and a successful export closes it.
- Stage and export report B-rep validity. Export shows shell count and build-volume fit separately.
- Export all bodies or one named body from the current prefix as STL or STEP, including a hidden body. The checks, bounds and download refer to the chosen solids.
- **Body appearance.** Open the appearance editor from the creating step’s body
      chip. Pick a material type (for example metal, plastic or wood), a colour and
      a finish (matte, satin or gloss). Preview changes on the body, cancel to restore
      its look, or apply as one undoable edit. Later joins and cuts keep the appearance.
      [Body appearance study](mockups/08-body.html)
- Save and recall named section planes, offsets and viewing sides with the document.
- Save the current model view as PNG from the document menu. The image uses the viewport resolution, camera, visible geometry and current appearance. The export journey compares the image with the displayed canvas in both themes.

- Fit check highlights exact intersecting material on the active slice. The Wristle journey verifies overlays for SW1 and U4 and their disappearance after relief. [Enclosure placement](../e2e/enclosure-placement.spec.ts)

## M5.x — Boolean operations

**Status** — Complete

Extrude and revolve share the operation row. Their previews use the same added,
removed and discarded material cues as Offset Faces. [Boolean contract](showcase/BOOLEANS.md)

- [x] Add `intersect` to `ExtrudeOperation`/`KernelOperation`, the document validation and
      the worker boolean branch (`intersect`/`intersectWithEvolution`), with visible
      no-base and empty-overlap errors.
- [x] Replace the extrude `<select>` with one segmented row on extrude **and** revolve:
      `new body · join · cut · intersect`, always in that order, all four visible.
      `new` stays the document key; the visible label is `new body`.
- [x] Default the draft to `new body` with no body and `join` with a body. Never switch an
      operation silently after the draft opens.
- [x] Preview grammar:
      - `new body`: result body normal, no diff;
      - `join`: added material (result minus target) in the highlighter;
      - `cut`: removed material in cut red; ghost the tool outside the target;
      - `intersect`: keep the overlap normal and ghost the discarded target/tool volume;
        never red.
      The result body itself is never repainted.
- [x] Add a `--cut` removed-material token to the app palette and extend the viewer's diff
      layer to support the ghost state.
- [x] Request diff meshes for extrude/revolve previews only (like `offset-draft`), not for
      committed steps or export.
- [x] Through-all remains cut-only. Cut/intersect need a base and a non-empty result;
      no-overlap/no-base are visible errors, never empty steps.
- [x] Timeline: operation in the meta (`12 mm · cut`), output chip stays `+`/`→`; `−` is
      reserved for consumes. Re-edit restores the baseline operation.
- [x] Tests: new body/join/cut/intersect volumes, diff triangle sides, no-base and
      no-overlap errors, through-all cut-only, edit/cancel, and the segmented row in both
      feature forms.

**Acceptance criterion** — extrude and revolve share the four-operation row and every preview distinguishes
added, removed and discarded material without repainting the result body.

## M6 — More shape

### M6.0 — Sketch layout operations (pattern, mirror, offset)

**Status** — Complete

- [x] Schema v27 stores parametric layout operations inside a sketch. Rebuild generates exact
      lines, circles and arcs from the solved source. Instance IDs survive parameter edits
      and file round trips.
- [x] Rectangular patterns support rows and grids, with independent counts and signed spacing.
- [x] Circular patterns support a sketch centre point, count, full or partial sweep, and
      rotating the copies or keeping their orientation.
- [x] Sketch mirror reflects curves across a line or reference axis, and retains the source curves.
      Its axis mark and reflected edges reopen the mirror in the sketch.
- [x] Selecting source curves opens the layout actions. A dashed preview shows the proposal.
      Apply is one undo entry. Saved operations reopen in the sketch with the same controls.
      Rectangular and circular patterns reopen from their pitch mark or any generated edge.
      The timeline keeps one sketch step.
- [x] Patterned and mirrored profiles support model-view picking, extrudes and cuts. The
      mounting-hole and mirrored half-section journeys cover re-editing downstream solids.
- [x] Closed-loop Sketch Offset follows its source lines, arcs or circle. The sketch mark
      and generated edges reopen the distance, side and corner controls. Open chains,
      collapsed loops and self-intersections report an error. The groove cut journey
      checks the rebuilt volume after reopening and switching from miter to round corners.
- [x] Move / Copy selected sketch curves by signed X/Y offsets. The displacement mark reopens the layout and moving a closed profile preserves its identity.

The design and stored-operation decision are recorded in the [showcase](showcase/) and
[ADR-0004](decisions/0004-sketch-layout-operations.md).

### Feature/body patterns and shape

- Linear body pattern along world X, Y or Z. Count includes the source, pitch is signed and each copy has a stable body ID.
- Circular body patterns around a world axis through a pivot. A full turn spaces each instance once. A partial sweep includes its endpoint. Copies keep their IDs through count edits.
- A second world direction turns a linear body pattern into a grid. Each direction has its own pitch and count, with a limit of 256 instances including the original. Row and column identify each copy through edits and reopening. The Drum pad sampler example lifts one coloured pad from a 4 × 3 bank.
- Pattern a through-all extrude cut around a world axis on the same target body. The Bolt-circle flange example drives every instance from one editable hole diameter. The cut step’s menu starts the pattern.
- Pattern a through-all extrude cut along a world axis with signed pitch. The Pocket enclosure lid repeats one rounded vent and reports the first instance that misses the target.
- Mirror a through-all cut on its original target across a world or named datum plane.
- Mirror a patterned through-all cut, including its seed. The two vent rows in Pocket enclosure follow changes to the pitch, count and source slot.
- Pattern a reflected through-all cut alone or include its original as a pair on the same body.
- Mirror Body across a world or earlier datum plane. The reflected copy has its own body ID and follows edits to the source and plane.
- Create a named datum axis from a straight edge. The worker resolves the edge on its owning body at that point in history. The axis has a visibility chip and a replacement-edge action.
- Use an earlier datum axis for circular body and cut patterns, including the axis position as the rotation pivot.
- Skip individual linear cut stations. The Pocket enclosure omits station four for a connector and mirrors the surviving cuts.
- Use a cylindrical face to define a rotation axis for a circular pattern or revolve. Follow the bore centre after a diameter edit on Bolt-circle flange and offer repair if the cylinder disappears.
- Datum points follow a solved sketch point and its support into model space. They have a visibility chip and a source picker for repair.
- Angle a datum plane from a starting support around an earlier straight-edge datum axis.
- Construct a plane through three earlier datum points. Pick order sets the origin, X axis and normal. Coincident or collinear inputs diagnose the plane and its dependent sketch.
- Revolve around a straight model edge or an earlier datum axis. Add a 3D axis
      candidate to the model picker and surface lost-axis and invalid-profile errors
      in the form.
- [Fastener hole placement study](../work/fastener-holes.html) with body-first placement on a sectioned enclosure. Select the body in model view, choose Hole, then pick the centres. The preview shows the drilling diameter and depth in the chosen body.
- Body-first Hole feature with coplanar sketch-point centres, editable M3 clearance and tap-drill presets or a custom diameter. Through all cuts one target body. Blind depth starts at the surface under each centre. The enclosure journey covers two post heights, retargeting, a missed cut, editing and reopening.
- Hole supports counterbores and countersinks using the [Editable section](../work/hole-head-seats.html) controls. The Pocket enclosure lid uses four Ø6.4 × 2 mm counterbores around M3 clearances. Recesses reaching the underside at a selected centre block Apply.
- **Combine.** Select an existing target and tool in the feature popover. Join, Cut and Intersect preserve the target ID. Keep tool preserves the tool ID and appearance. Consume ends the tool at this step. Later steps that need it report the missing input. The same editor previews new and existing steps.
- **Plane-based Split Body.** A world plane or earlier named datum divides one body into two independently addressable solids. The datum owns its offset. Each half retains its identity when the plane moves. A failed split leaves the original body available and reports the error.
- Split an enclosure blank at a planar model face. The split follows the seating face as it moves. Reselect repairs a lost reference and both halves keep their IDs.
- **Move body.** Preview exact world X, Y and Z translations and edit them later in history. The step references the same body (`→`).
- **Copy Body by translation.** Choose Copy in the Move editor. The original stays in place and the new chip owns the translated copy.
- Import a single STEP solid as a body with a stable ID and a self-contained
      source in the .cad document. Use it as a kept tool in Combine.
- **Rotate bodies.** Move and Copy take a signed angle and world X, Y or Z axis through a specified XYZ pivot.
- **Align planar faces.** Move or copy a body so its selected face opposes a stationary face at a signed clearance. Upstream changes rebuild the placement.

### STEP import and appearances

- Store each editable document once in IndexedDB. A tab restores its own active ID. Revision-checked transactions protect concurrent edits and deletions. Exercise migration, quota failure and switching between imported boards with the Wristle fixture.
- A STEP history step owns the source and produces a regular body. Read the part’s root colour when supplied. An explicit body appearance overrides it, and Default restores the source colour. The Pocket enclosure PCB exercises both lid and case cuts.
- Inspect a multi-solid file and import one placed solid. The Wristle browser trial checks repeated part placement and the board’s identity and colour through a kept cut and editable-file round trip.
- Import several selected parts as independent body outputs of one step. Keep names, placements and colours, derive stable output IDs, and check a downstream clearance cut after reopening.
- [Profile the populated Wristle PCB and its 10-solid fixture](TESTING.md#populated-pcb-import-benchmark) on example open and saved-document reload.
- Cache display meshes and picking references for unchanged imported assembly parts across a reload. See the [Wristle measurements](TESTING.md#saved-assembly-display-cache).

### Timeline: bodies and groups

- A New body extrude or revolve creates an independent body. Its creator ID
      and eye survive editing, rollback and file round trips.
- Join, Cut and Intersect target one body. Losing that body reports an error
      and offers reselection. An intersecting cutter leaves adjacent bodies intact.
- Selecting a body chip highlights its solid at the current history position. Rename and isolate work from creator and reference chips. Ending isolation restores the saved eye states.
- **Multi-profile New body extrude.** Disconnected profiles produce independent solids. Each output has its own body controls. The Gauge pins example covers a profile edit and a Move of one output. [Body identity](decisions/0009-profile-body-identity.md)
- Assign colour, material and finish independently by stable body ID. The locating plate retains its appearance after its counterbore and when reopened.
- Split halves inherit their source appearance and accept independent overrides.
- A translated copy inherits its source appearance and accepts independent overrides.
- Combine references its target (`→`) and records a kept (`→`) or consumed (`−`) tool. A disconnected result leaves both inputs intact and surfaces an error.
- Extrude Join and Revolve Join require one connected result. Failed joins preserve the target and offer New body in the editor.
- Named groups persist contiguous feature IDs and dissolve singletons. Group edits use document undo. [ADR 0007](decisions/0007-timeline-groups.md)
- **Group interactions.** Named, collapsible groups of related history steps; a bracket across the
      members, a stack chip when collapsed (mark + name + count; **no peek**), collapse
      always allowed (if the cursor is inside, it moves to the end with no active step,
      as on a background click). A drawing dropped onto an adjacent step groups it.
      A legal gap reorders. A group-edge member can lift out at the header.
      Keep groups contiguous and dissolve singletons. The name opens rename/disband
      independently of disclosure, even when collapsed. Disband keeps order and supports undo.
      Pattern/mirror/offset are sketch objects listed in the sketch step's detail, not
      timeline rows.
- A missing body input has a dotted repair chip on its dependent step. It opens the source sketch or creating step, or the feature editor to choose a replacement. Restoring the original output restores its references.
