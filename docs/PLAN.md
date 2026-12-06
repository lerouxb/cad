# Plan

The [next steps](NEXT_STEPS.md) list the next few tasks in working order. The
[design audit](DESIGN_AUDIT.md) compares the studies with the app.
The [Fusion feature inventory](showcase/BACKLOG.md#design-audit--what-the-real-part-uses-2026-11-02)
records what the Disqo assembly used.
The [FluidCAD audit](FLUIDCAD_AUDIT.md) records the feature gaps and source links as of 4 December 2026. The [SolidCraft audit](SOLIDCRAFT_AUDIT.md) motivated the enclosure, inspection and exchange work below. The [PhysCAD audit](PHYSCAD_AUDIT.md) records the sources for the pattern, sketch, recovery and later workflows below.

Each milestone has one status under its heading. **Complete** means its scoped
checklist and acceptance criteria are met. **In progress** means some scoped work
has shipped. **Planned** means the scope is defined and implementation is ahead.
**Deferred** means there is no delivery commitment. Checkboxes track individual
deliverables. Later extensions belong under the milestone that will deliver them.

## Can I build the Disqo enclosure here?

Fusion inventory from 2 December 2026. App coverage updated 6 December 2026.

Start with the case and lid as two editable bodies in one document. The original
read-only audit counted 113 timeline steps, 14 sketches and 17 components in
`Disqo / rounded-square`. It recorded feature families and counts. We have
not replayed its geometry, dimensions, selections or individual feature options.

| What the Fusion audit found | What works today |
| --- | --- |
| 14 sketches, about 38 extrudes, 4 construction planes | Constrained profiles and face sketches drive body-targeted extrudes. Construction planes support offsets, midplanes, signed angles about a hinge and three linked datum points. Blind, symmetric, start-offset and through-all cut cover common enclosure operations. Extrude can also stop at a parallel face or datum. General to-object, to-next and taper remain open. |
| 6 chamfers, 5 fillets, 1 shell, 6 Combines, 1 Split Body, 10 timeline groups | Constant-size blends, open-face Shell, Keep tool / Consume, world-, datum- and face-plane splits, and named collapsible groups are implemented. A kept solid can cut a clearance pocket and stay in the document. |
| 11 Offset Faces for glass, PCB, gasket and battery clearances | Planar walls, complete cylinders and supported line/arc walls can be adjusted. Trimmed blends and mixed face sets can still fail. The [offset audit](OFFSET_FACE_AUDIT.md) passed 623 of 742 signed example offsets at ±0.25 mm. The clearance gauges reproduce four fit types with measured gaps of 0.15–0.50 mm. The original eleven edits still need the Disqo dimensions. |
| 4 mirrors, 2 rectangular patterns, 1 circular pattern, 1 free Move | Sketch mirror and both sketch patterns work. Move / Copy supports translation and rotation around a world axis through a pivot. Bodies can mirror across a world or named datum plane and repeat along a line, in a two-direction grid or around an axis. Move can align two planar faces with a signed clearance. Through-all extrude cuts support linear and circular patterns and mirroring, including a mirrored pattern or a patterned mirror. Other feature families remain open. The inventory does not identify the inputs to those seven mirrors and patterns. |
| 6 component inserts, 1 rigid group, 2 position captures | A placed solid from a STEP assembly can be imported as a body, positioned and used as a kept clearance tool. Several chosen solids can share one import step and retain independent body controls. M6 covers the first grounded and fastened components. Nested assemblies and linked mechanisms follow in M8. |

**Pocket enclosure** in the Example menu exercises the case-and-lid portion of the audit. The imported controller PCB sets the seam at its top face and serves as the cutting tool for the case pocket and two lid recesses. A 0.5 mm offset clears one end wall, and two handed keys register the lid. Four screw centres drive M3 through clearances in the lid and 6 mm blind tap drills in the case. Both parts share the Enclosure width step. The browser trial widened it from 62 to 64 mm, reopened the editable file and exported three valid solids, including the visible controller board.

A second trial imported an 8 mm³ asymmetric STEP mounting tab, rotated it about an off-centre pivot and cut the case with its datum-mirrored copy. Moving the datum by 1 mm changed the removed volume from 7.5 to 3.5 mm³ after reopening. The Wristle PCB trial distinguished two instances of the same resistor at their supplied positions among 152 solids. Selecting the board produced a 37 × 37 × 0.71 mm solid. A kept cut in a 3 × 5 mm gauge removed 10.65 mm³. Reopening preserved the cut, board identity and source colour. These trials used the installed dependencies. The original component placements, rigid group and clearance edits still need a trial against the actual Disqo geometry.

The board and SW1 housing have since been imported together and reopened after a kept cut in a test block. Separate tests cover a standoff following a moving end face and a PCB aligned to a ledge with 1.5 mm measured clearance. The **Wristle enclosure fit** geometry study brings those operations together with a removable lid. Four annular posts seat the board underside. The example imports all 152 placed solids from the populated PCB. The exact intersections below are for the unmodified trial case and lid after re-opening and STEP export. Volumes over 0.000001 mm³ count as interference. Zero-volume pairs within 0.000001 mm count as contact.

| Enclosure body | Interference | Volume | Touching without overlap | Clear pairs |
| --- | --- | ---: | --- | ---: |
| Case | SW1 · solid 5 | 0.77416 mm³ | Wristle PCB and SW1 · solid 4 (housing) | 149 |
| Lid | U4 · solid 1 (ESP32 module) | 18.52013 mm³ | None | 151 |

The editable **SW1 surround relief** and **U4 lid recess** cuts give each former interference about 0.20 mm clearance. The lid recess leaves 0.955 mm of its original 1.5 mm thickness. After reopening and exporting, all 152 lid pairs are clear. The case has 151 clear pairs and one designed board contact, verified separately at each of the four standoffs. These dimensions are trial allowances. **View options → Inspect → Fit check** repeats the check on a chosen body at the current history step. Each overlap reports its volume. Locate isolates its STEP component for inspection. Fit check can recall a saved section and colour the intersection of each overlapping solid with the cutting plane. The Wristle example includes slices through the switch surround and lid underside.

The separate **Enclosure clearance gauges** study uses representative PCB, glass, gasket and battery dimensions. Its measured gaps are recorded in the [offset audit](OFFSET_FACE_AUDIT.md).

## Strategy

Ship a **vertical slice** early: one sketch → one extrude → orbit the solid. That proves
the whole pipeline (solver → profiles → kernel → worker → renderer) and exposes the
integration problems while the codebase is still small. Depth comes after that: history,
then sketches on faces, then more features.

Finish the core graphical editor first. Judge it on real work: designing an enclosure, exporting a part for 3D printing, mocking up a woodworking joint, and arranging furniture in a room. Bring component placement and simple motion into that work while the interaction design is still open. Use the installed solver and kernel first, and test uncertain bindings on a small part before scheduling an upgrade.

Disqo and the Wristle PCB give us real geometry for checking fit and rebuilds. Keep ideas that earn their place on other projects too, such as a drilling sheet someone can take to the workshop or a machining setup they can reuse on a second part.

When studying an operation, revisit the linked competitor examples for the picks, defaults, preview and recovery they show. Record a particularly instructive screenshot, tutorial step or test alongside the design question it answers, then try the gesture in our own sketch, stage and timeline. The clamp tutorial’s history pick for a mirrored cut is one such example. [FluidCAD study references](FLUIDCAD_AUDIT.md#what-the-public-source-and-tutorials-add) · [SolidCraft study references](SOLIDCRAFT_AUDIT.md#what-the-public-source-and-demonstrations-add) · [PhysCAD study references](PHYSCAD_AUDIT.md#what-the-public-manual-and-plugin-example-add)

File and code editing implementation starts after all core GUI features are in place. An earlier source-editor mockup is optional. A native iPad trial comes after the browser app has proved itself on real projects. CAM can wait for an actual CNC use case.

## Design contract (from the studies; the prose is final)

The mockup HTML/CSS is illustrative. The **index and notes prose** are the design rules.
The app should feel like an annotated drawing on paper, not a dashboard.

1. **Typography carries the interface.** Feature names, dimensions and states are set as
   type. Thin rules instead of cards; boxes only when a decision needs a boundary. Carbon print sets the day and night paper, ink and line weights. Instrument Lettering uses bold condensed names and titles,
   sans controls and labels, and monospaced measurements.
2. **One highlighter, used for state.** Yellow, pink, blue or green; one at a time. It
   means current, selected or changed. It is never decoration.
3. **Day and night are the same system, inverted.** Every surface must work in both.
4. **The timeline is the only permanent structure.** No sidebar, ribbon or mode switcher.
   Selecting a step displays its history prefix. A separate three-dot button opens step management. Every step has
   an editable name.
5. **Controls appear where the decision is.** Tool and options rows follow the current stage; a dimension
   editor at the dimension; support choices only when starting a sketch; export is a page
   because it is the end of the job.
6. **One contextual surface: the draggable stage popover.** Forms and transient
   decisions (extrude parameters, support choice, pattern/mirror/offset, file browser,
   body appearance, error recovery) live in a floating paper note over the stage. It is
   draggable by its header, stays where it was moved, and is clamped inside the stage.
   Body and Extrude/Revolve editors use a Direct leader to their timeline owner. Sketch editors follow the first selected element. See the [interaction contract](showcase/INTERACTION.md).
   Every popover ends with one footer: a one-line summary of what will happen, then a
   quiet `cancel`, then the primary `apply` (or the verb of the operation); a destructive
   action is quiet and separated. Editing reopens the identical popover pre-filled, and
   `cancel` restores the values from when it opened. It never becomes a permanent
   sidebar. The stage foot pairs health with view controls. The ruled line below
   history carries status and history feedback. Suppress/Unsuppress and Delete…
   belong to the anchored step menu. The [workspace study](mockups/01-history.html)
   shows the accepted arrangement.
7. **The background is a tool.** The sketch grid is the snap grid. Its step adapts to the
   zoom (and can be entered free-form), the scale bar shows one cell, and snap can be
   switched off while the grid stays as a reference. No wallpaper texture.
8. **One home for every fact.** Document identity, undo/redo and appearance in the
   header; creation actions on the selected sketch or support; history/names/summary in
   the timeline, feature parameters in the popover; solver/body health in one stage
   status line; tools, selection and view in the stage corners. Nothing repeats.
9. **Separate the study from the app.** The mockup bar is not app chrome. Appearance is a
   quick-access app setting in the header; a future settings surface can hold the rest.
10. **Typography is a contract.** Three families, eight app roles, one separate editorial
    layer for design pages. No raw type values outside the token block; run the audit
    before calling a UI change done.

**No red errors.** Failure is ink, a dotted rule and a single “!”; the highlighter is
reserved for the active choice. A failed step stays in history and the last good body
stays on the page.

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

**Status** — Planned

- [x] Fit the document and example menus, sketch tool rows, feature editors and timeline within phone and tablet viewports. Chromium exercises the same edit in portrait, landscape and at desktop size.
- [x] The model status line opens per-step history and solid timings with cache hits. The [Wristle benchmark](TESTING.md#per-step-rebuild-timings) reads the same table after opening the example and after editing the switch surround.
- [ ] Recover an earlier autosave from the Document menu after reopening the browser. Restore the chosen revision as a copy. Measure retained storage with the populated Wristle PCB and verify that recovering in one tab preserves work in another.

## M4 — Sketch supports: datum planes and faces

**Status** — In progress

World, datum and face-supported sketches rebuild and recover lost supports.
Healthy sketches can change support. Extruding to an object or the next face remains open.

A sketch support is resolved from references, then given a stable frame. Datum planes
come first: they cover "sketch in thin air" and share the resolution/recovery machinery
with face sketches.

### Datum planes

- [x] `DatumPlaneFeature` in the document (a history step, no body):
      offset from one support, midplane between two parallel supports, signed angle about a datum axis, or a plane through three ordered datum points.
      Distance is a number until M7 expressions.
- [x] Resolve offset: origin = base origin + base normal × distance; keep the base frame's
      axes. `base` can be a world plane, a face, or another datum plane (chains).
- [x] Resolve midplane: both bases must be parallel; origin = midpoint, axes from the
      first. Non-parallel bases produce a visible feature error.
- [x] Offset from XY is the "thin air" case. Datum-chain bases follow edits via the
      ordered rebuild.
- [x] Face-backed datum planes (and midplanes) refresh from the source feature's cached
      prefix solid, then propagate through datum chains and dependent sketch snapshots.
- [x] Timeline rows for planes; edit type/bases/distance; suppress/delete cascades through
      dependent sketches, extrudes and datum chains.
- [x] Render planes in 3D (translucent quad + axes), pick them to start a sketch, and hide
      inactive ones while sketching. The model view is hidden in the sketch stage, so
      inactive planes are not shown while sketching.
- [x] Per-datum **visibility** (`hidden`, schema v8) separate from suppression: hidden
      planes stop rendering and picking but still rebuild and remain valid sketch
      supports. The plane chip carries an always-visible eye toggle (outline shown,
      struck hidden); it is the only visibility control, and hidden steps dim without
      extra meta text. Broader annotation and construction visibility controls remain
      the M8 design pass.
- [x] Datum-plane drafts preview the candidate plane in the model view (updated live from
      type/base/distance) while the body is dimmed.
- [x] The chosen sketch support previews its plane on a dimmed body. Lost references
      surface recovery actions.
- [x] Tried XZ, the named Midplane, and a planar plate face on one part. Use one
      support row with Pick. Choose a face in the model or a world plane or named
      datum in the picker. Preview the chosen support and create the step on Sketch.
- [x] The support row implements Pick, face flip and two-level Escape (PICKS §5).
- [x] Datum/world sketches project the rendered prefix body's B-rep edges into the sketch
      frame as faint fixed reference lines, so a plane sketch has a spatial reference to
      the body that exists at that step. Face sketches keep their supporting boundary.
      Explicit user projections (arbitrary edges/faces) remain separate.
- [x] Support details: face role and area, curved-face explanation, and datum definition.
- [ ] Decide whether to show a pending “untitled” history row before applying the
      sketch support (mockup 04).

### Sketches on faces

- [ ] Slice the model at the active sketch plane while drawing. Try a switch opening inside the case, clip the obstructing model reference, and restore the previous camera and visibility on Finish or Cancel.

- [x] Face → `TopoRef` on selection; `PlaneRef.kind = "face"` (schema v5)
- [x] Deterministic face frame (origin, x-axis) + cached frame fallback
- [x] Sketch on a planar face of a solid; the 2D sketch surface uses the face frame and
      the model overlay/extrude map through it (no 3D camera turn needed)
- [x] Project the supporting face's boundary into the sketch as fixed reference
      geometry, and label it. Projected lines/circles are selectable and constrainable;
      they start as construction, and a selected line/circle can toggle to a normal
      profile boundary (still fixed/derived) or use its `source face` chip. Outlines are
      cached on the sketch feature and re-derived after every rebuild.
- [x] **Analytic projected circles (schema v15):** a sampled circular face boundary is
      stored as one fixed reference circle (centre + radius), not a chord polygon, so a
      point can take `pointOnCircle` and slide around it. Elliptical/non-circular
      projections remain polylines.
- [x] **Live reference geometry**: projected point/line/face outlines store the `TopoRef`
      they came from and are re-derived on every rebuild. The automatic support boundary
      resolves against the source feature's prefix (downstream booleans cannot move or
      split it); user projections resolve against the body at their sketch's step. Both
      keep cached geometry (marked stale) on a topology change.
- [x] Line endpoints snap to circle centres, quadrants and line–circle intersections.
      Circumference snaps create point-on-circle constraints.
- [x] **Line snapping regression:** every existing line is a snap target (ordinary sketch
      edges, the fixed X/Y axes and projected boundaries), with points, crossings, lines
      and the grid in that order. A snapped vertex gets a `pointOnLine` for every line it
      lies on; at a crossing it attaches to both lines, and snapping to an existing point
      reuses that point (coincident). Drawing tools are not intercepted by existing curve
      hit targets. E2E covers off-grid edge snapping and a crossing.
- [x] Projected references participate in the solver as fixed (group-0-like) entities, so
      point-on-line / point-on-point / coincident constraints work against them. Points
      and edges are snap targets; snapping a vertex to a projected edge adds a
      point-on-line constraint so the drawn geometry stays attached.
- [x] `resolveRef` on rebuild: exact → geometric fallback → lost-ref error with
      "reselect". The worker resolves the stored `TopoRef` against the source prefix body;
      the E2E covers a stale role resolved geometrically and a lost face surfacing.
- [x] **Lost-support recovery surface (first slice):** failed face refs are tracked as
      derived `RebuildInputs.lostFaceRefs`, the step shows `lost · cached frame`, and the
      detail offers reselect (pick a face first) / open sketch / revert. Datum bases open
      the datum editor for reselect. Broader recovery flows remain open.
- [x] Handle flipped face normals and sketches created on the "back" of a face. Face
      frames preserve their original side when a live normal flips (up to sign), and the
      support popover has a `flip side` action for a face before creating the sketch.
- [x] Change an existing sketch’s support from its step menu. Preview the local
      geometry on the candidate plane and apply as one undoable edit.
- [x] Extrude to an earlier parallel planar face or datum. The current prefix determines the distance.
- [ ] General to-object termination with a stored `TopoRef`, plus first/last face encountered along the extrusion. Resolve against the target body at this history prefix and report a missing intersection.
- [x] Project arbitrary body **faces and edges** into a sketch with the `project` tool
      (the support boundary above is automatic): picks drive a `ProjectPopover`, the
      result is one sketch edit (one undo entry) with fixed reference loops/open paths,
      and the app returns to the sketch. Faces project as closed loops (analytic circles
      when circular); edges project as open reference paths, with a closed circular edge
      kept analytic. `include 3D`, intersect and project-to-surface are deferred; see M9.
- [x] **Projection parity:** projected points/lines/circles are marquee-selectable,
      render their constraint marks, snap (lines, circles and points), dimension (forced
      to reference when only fixed/projected geometry is measured), and refresh live from
      the body at their sketch's step.
- [x] Topological-naming regression test: change base height, boss on top face follows
- [x] UI: unsupported (curved) face → clear explanation, no broken state
- [x] **First slice landed:** face refs + deterministic cached frame, sketch on a planar
      face, and frame-aware extrude/overlay.
- [x] **Second slice landed:** live projected face-boundary references, cached
      projections with stable identities, solver participation, and source-height
      regression coverage.
- [x] **Datum slice landed:** offset/midplane features with chained bases, timeline
      edit/suppress/delete cascade, datum supports in the sketch picker, dependent
      sketches/extrudes following offset edits, 3D plane quads, and ray-picking a datum
      to start a sketch.
- [x] **Live face-base slice landed:** face-backed datums refresh from the source prefix,
      propagate through datum chains and dependent sketches/extrudes, and follow base
      body edits.
- [x] **Lost-support slice landed:** live face-ref failures mark the step and use the
      cached frame, with reselect/open sketch/revert.
- [x] **Flip/normal slice landed:** live face frames stabilize against the side the sketch
      was created on, and `flip side` lets a face sketch start on the opposite side of the
      face. A base-height edit keeps the flipped frame stable.
- [x] **Resolve/preview slice landed:** `resolveRef` exact + geometric fallback on the
      source prefix, and the support picker previews the chosen plane while dimming the
      body. See M6 for planes through linked datum points.

**Acceptance criterion** — sketch on an offset plane in empty space; sketch on a midplane between two
faces; change the offset or the base plate height and every dependent sketch/feature
follows; deleting a base face produces a visible, recoverable error.

## M5 — Refinement features

**Status** — In progress

Blends, shell, supported face offsets, measurement and export have shipped.
Sketch annotations, additional offset cases and richer body appearances remain open.

### Sketch refinements (from gap backlog)

- [x] Centre-to-centre sketch slots use two tangent semicircles and parallel sides. One editable diameter drives the width of the Pocket enclosure’s patterned vents.
- [x] Draw a regular polygon from a centre and corner. Equal sides and a construction circle keep the Captive nut plate pocket regular when resized.
- [x] Make circles and arcs concentric by constraining their centres.
- [x] Split a sketch line or arc at a picked point. Both pieces share the endpoint and existing profile selections keep their identity.
- [x] Trim a circle between intersections, retaining the chosen arc and reporting affected dimensions or downstream profiles.
- [x] Chamfer a sketch corner with an editable equal setback. Two construction legs preserve the original intersection and an ordinary line closes the profile.
- [ ] Construct common tangents between two round curves, tangents through an external point and angle bisectors between lines. Preview the available solutions before picking a side. Drag the inputs to verify the chosen construction stays constrained.
- [ ] Add a reference image on the sketch plane for tracing, with placement, scale and visibility. Keep it outside profile extraction.

- [x] Horizontal and vertical alignment for a pair of sketch points. H shares Y, V shares X, and a downstream Hole follows the pair when dragged.
- [x] Collinear constraint. The solver has no collinear primitive, so it maps to
      parallel + point-on-line (a shared endpoint needs only parallel); it is one
      document constraint/chip with solver and drag rows. Covered by unit tests
      (solver, DOF and drag) and the collinear e2e case.
- [x] Sketch-create variants in the tool options row under the tool line (the same row
      as the select filters): corner / center / 3-point rectangle, center / 2-point /
      3-point circle, and 3-point / center / tangent arc. The 3-point rectangle uses
      parallel/perpendicular (it can rotate); the centre arc is CCW from start to end;
      a tangent arc starts at a line endpoint because `slvs` tangency needs a shared
      endpoint.
- [x] **Constraint mark grammar, Phase 1** (`docs/showcase/CONSTRAINTS.md`): a pure
      `src/sketch/constraintMarks.ts` layer draws equal ticks/group order, point-on-object
      rings and normal/radial ticks, the symmetric connector + inward chevrons + active
      axis, coincident ring/dot, midpoint half-dot, fix pin, the perpendicular square
      (falling back to badges + tie), the collinear tie/badge and the tangent diamond/tick.
      H/V/∥/⊥/≡ stay as badges; marks are screen-space and styled quiet / hover /
      selected. A mark is its constraint's handle: hover links the companions and
      participants, click selects the constraint, Backspace/Delete removes it
      (constraint selection is ephemeral). The angle inline editor now shows `°`
      instead of `mm`.
- [ ] **Constraint marks, Phase 2**: conflict ghost + `!` for the checked preview
      (2a); stacking slots/LOD clusters, the hover fan, the cursor chooser, pinned drag
      with `reset position`, label priority and coarse-pointer hit targets (2b).
- [ ] **Measurements, Phase 3**: open arrowheads on angle/radius leaders, the diameter
      through-line/leader choice, witness-line gaps, label collision defaults, and the
      0° angle behaviour.

### Model refinement

- [x] Extrude start offset — blind and symmetric extrudes accept a signed displacement along the sketch normal.
- [x] Give the two sides of an extrude independent distances. Keep each side editable in preview and history.
- [ ] Extrude taper angle — drafted side walls without a separate Draft feature

- [x] Fillet (constant radius) on selected edges, with failure handling
      (`filletWithEvolution` so downstream refs survive). Schema v9 `FilletFeature`;
      edges are `EdgeRef` = two adjacent face refs + an edge hint, resolved by their
      shared boundary so a plate resize keeps the fillet. Multi-edge selection in the
      model view (Shift adds/toggles) opens the selection popover; `fillet` starts a
      UI-only draft that previews through the kernel, with radius, removable edges,
      cancel and apply. The worker re-derives face roles geometrically after a fillet
      (OCCT reports an empty evolution) and names the rounds `fillet:round:<i>` so the
      step highlight and downstream refs work. Lost edges / impossible radii are
      visible step errors; the unchanged body stays visible.
- [x] Chamfer (constant distance) on selected edges, sharing the fillet's `EdgeRef`,
      multi-edge selection, preview, live edit, failure handling and role re-derivation.
      Schema v10 adds `ChamferFeature`; the example ships a suppressed `Beveled plate`
      alternative on the same four edges.
- [x] **Shell (open faces)** — schema v11 `ShellFeature` (open-face `TopoRef`s + wall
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
- [x] **Revolve v1** — schema v14 `RevolveFeature` for a closed profile swept around an
      in-plane sketch line or X/Y axis. The profile popover's `revolve…` chip opens a form
      with explicit axis chips or a stage click on a sketch line/X/Y reference (no silent
      default), 1–360° angle, ccw/cw for partial, new/join/cut, live worker preview,
      re-editable history step and cancel/restore.
      Regions must stay on one side of the infinite axis or touch it. The PICKS profile
      list and `axis · line N · construction · pick` candidate mode (with the candidate
      highlight and Escape-first exit) are in. The source sketch supplies the start
      profile overlay, and partial revolves show an end-profile ghost and draggable
      angle arc. Contract: `docs/showcase/REVOLVE.md`
- [x] **Feature drafts open on the model**. Extrude and revolve drafts and editors
      show the read-only source sketch on its plane alongside the preview. Profile
      click/box/lasso and in-plane axis picking stay on the model. `look at sketch`
      turns the camera normal to the plane, and `fit` restores the oblique draft view.
      A one-sided blind extrude has a draggable height arrow, and a partial revolve
      has a draggable angle handle. See the [draft-view contract](showcase/DRAFT_VIEW.md).
- [x] **Offset Faces v1 (planar + full cylinders)** — schema v12 `OffsetFaceFeature`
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
- [x] **Offset Faces v1.5** — planar moves with supported slanted walls, blind cylinders
      with planar bottoms, partial cylinders with planar radial caps, and a normal arrow
      with a dashed source-face boundary.
- [ ] **Offset tangent-chain selection** — expand the face pick and retain the
      current offset validation.
- [x] **Adjacent planar offsets and patterned cylindrical walls.** Select multiple
      distinct supporting planes or complete cylindrical walls on the same body.
      Shared corners rebuild and blind wells retain their floors.
- [x] **Complete faces on turned parts.** Offset the exact line/arc section of a
      full revolve and replay subsequent extrude cuts and joins. Covers the bishop's foot,
      collar and crown tip. See the [example face audit](OFFSET_FACE_AUDIT.md).
- [x] **Straight and curved walls on extruded parts.** Offset a single wall in a
      line/arc outline and preserve the contact angles at its joins. Later extrude cuts
      and joins replay. The radio cabinet, grille slots and chair runner have volume checks.
- [ ] **General curved face offsets.** Extend to trimmed curved patches, tangent
      chains, mixed surface selections and B-spline faces.
- [ ] **Direct blend rebuild during offset** — revisit with a feature-graph ADR.
      The supported workflow is to insert the offset before the fillet in history.
- [x] Selection UX: box and lasso select model edges, hover prehighlight, selection
      filters, and Select Other for cycling overlapping picks. Box = every projected
      vertex inside (window), lasso = touched/crossed; both select through the body,
      Shift adds, an empty marquee is a no-op, and the same jobs feed the fillet/chamfer
      set. Faces are a second multi-set: Shift-click and the marquee under the `faces`
      filter collect them, the face popover offers `new sketch` / `offset face…` /
      `shell…`, and a plain pick replaces the other kind. Edge-chain selection is still
      open.
- [x] **Selection contract** (`docs/showcase/SELECTION.md`): click selects and feature
      chips start operations. A profile has its own popover (`all / voids / auto`,
      `extrude…`, `revolve…`, `clear`); a face offers `new sketch` / `offset face…` /
      `shell…` and never extrude; edges keep `fillet…` / `chamfer…`. Normal sketch
      marquees select geometry/dimensions through the filter; only profile mode marquees
      regions. Geometry + dimensions mix,
      delete spans the allowed pair in one undo, and a selected dimension can open its
      editor from the popover. Reference geometry stays click-only and model Delete stays
      a no-op.
- [x] **Tool options row** (design: `docs/showcase/select.html` and `select-model.html`;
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
- [x] **Feature form inputs** (`docs/showcase/PICKS.md`): blends force the `edges`
      filter (read-only) and restore `all` on close; Select Other is hidden while a form
      is picking. Extrude/revolve list their profiles above the value; revolve has the
      `select` row and `axis · line N · construction · pick` candidate mode instead of the
      axis chip wall. Offset/shell/blend put their input row + list above the value, use
      `N selected`, `value · input` summaries and a scrolling list. Selection rows use
      ordinals (`Line 1`, `Face 1`).
- [ ] Offset's adaptive slider ceiling from the shortest **adjacent** dimension (the
      current ceiling is the body's shortest dimension).
- [x] **Browser test architecture** (`docs/TESTING.md`): area-split specs with shared
      helpers in `e2e/support/`, one `resetExample` setup per test, fail-fast default,
      4 local workers (~1.2 min for the whole suite), the example's metrics in one
      module, and authoritative `data-*` readouts instead of guessed pixel state.
      New ephemeral modes go into the shared reset, not individual tests. Blends live in
      `blends.spec.ts`.
- [x] Interactive [model orientation and guides study](showcase/orientation.html) covering cube snaps, free and upright orbit, world references, guide surfaces and hiding the widget.
- [x] The model viewport has a camera-synchronised cube, explicit plane and isometric views, continuous Upright and Free orbit, and optional origin, world planes, grid and checkerboard. View options groups Orbit, Projection, Display and Guides. The widget hides and restores in the top-right.
- [x] Orthographic and Perspective share framing at the orbit target. Projection changes preserve selection and the active feature preview. Navigation preferences persist across documents. [Camera decision](decisions/0008-model-navigation.md)
- [x] Look at a selected planar face, visible sketch profile or datum on the model stage. Frame selection beside Fit centers the selected faces, edges, profiles or datum and sets the orbit pivot. Display → Body edges toggles the ink outlines.
- [x] Section view in View options starts from a world plane, named datum or selected planar face. Offset and flip expose a hatched cut through the visible bodies. Hidden and isolated parts follow the same rules as ordinary model picking. Exports retain the complete chosen solids.
- Deferred view ideas:
  - [ ] **Previous view** beside Home. Restore angle, pivot and magnification after Look at, Frame selection, Fit or a plane jump. Treat each orbit, pan or wheel-zoom gesture as one move. Check both projections.
  - [ ] **Compare with previous step.** Study pressing and holding on a focused chamfer or cut, with keyboard and touch equivalents. Keep the camera fixed and preserve the selected step and open editor. Before implementing, resolve how to request and restore both history prefixes across suppressed or failed steps.
- [x] Feature selection highlights the geometry that feature created (mockup 03:
      selecting the gusset extrude washes the gusset, not the whole body). Extrude
      steps wash the faces whose `TopoRef.source` is that feature; a join/cut therefore
      shows only the faces it added.
- [x] Measure tool (distance, angle, radius, area, perimeter, centre of mass). `m` or the
      model tool row opens a mode; up to two face/edge targets are measured exactly in the
      worker by the rendered prefix's cacheKey (body properties with no target, face
      area/perimeter, edge length/circular radius, two-target minimum distance and face/
      line angle). The popover is the readout; drawing the measurements *on* the model as
      annotations (mockup 03) is still open.
- [x] **Measure by selecting in the model.** A face shows area and all-wire
      perimeter. An edge shows length, plus radius and diameter for a circle or arc.
      The selection popover keeps its feature actions available.
- [x] Two selected edges or faces show their exact minimum distance at the displayed
      history step. Two straight edges or planar faces also show the angle. Two
      complete circular rims show rim clearance and centre distance separately.
      Clearing or replacing a selection clears or replaces its measurements.
- [ ] Measure selected hole rims as a row or bolt circle, including on an imported body. Show successive centre spacings for a row or pitch-circle diameter and angular gaps for a circle. Check a missing station on the six-hole flange.
- [ ] Inspect hole stacks across touching bodies. List each coaxial bore's diameter, total grip length and unpaired holes. Check four lid screws against their posts, including a counterbore and a deliberately displaced hole.
- [x] Shell recovery marks unresolved opening faces in their rows, supports reselecting
      a replacement on the model and restores the original inputs on Cancel.
- [x] Repair lost fillet/chamfer edges individually on the input body.
- [x] Replace a lost offset face on the input body. Apply rebuilds with the original
      signed distance and the other faces. Cancel restores the original selections.
      Keep the other selected inputs and the feature parameters when reselecting.
- [x] Body health line: `1 body · 1 shell · valid B-rep`, alongside the volume and
      triangle readouts (mockup 03/05). The worker reports `bodies`, `shells` and BRepCheck
      `valid`; the foot's `body-health` readout exposes them. No raw open-edge count: seam
      edges would be misreported (see AGENTS).
- [x] Export STL + STEP from the worker, derived from the current rebuild state (not a
      frozen mesh). The file menu exports the last successful solid of the rendered
      prefix by its `cacheKey`: binary STL (same 0.05 tolerance as the stage, so the
      triangle count matches the stats) and STEP (`ISO-10303-21;`). Disabled when the
      cursor has no body; a cleared prefix cache is a visible error.
- [x] Export page (mockup 05): visible model, B-rep validity and shell count,
      units/scale/triangles/file size, fixed build-volume fit, and STL/STEP actions.
      Binary STL size is exact (`84 + 50 × triangles`). Opening export dismisses live
      editors/drafts and stage selection, and a successful export closes it.
- [x] Stage and export report B-rep validity. Export shows shell count and build-volume fit separately.
- [x] Export all bodies or one named body from the current prefix as STL or STEP, including a hidden body. The checks, bounds and download refer to the chosen solids.
- [x] **Body appearance.** Open the appearance editor from the creating step’s body
      chip. Pick a material type (for example metal, plastic or wood), a colour and
      a finish (matte, satin or gloss). Preview changes on the body, cancel to restore
      its look, or apply as one undoable edit. Later joins and cuts keep the appearance.
      [Body appearance study](mockups/08-body.html)
- [x] Save and recall named section planes, offsets and viewing sides with the document.
- [ ] Use the exact fit-check intersection to highlight overlapping material on the active slice.
- [ ] Let users choose material density and calculate mass from exact body volume. Add millimetre/inch entry and display at the UI boundary while keeping model geometry in millimetres.
- [ ] Combine clipping planes in a saved section. Cut away a quarter of the case to expose a switch while preserving the other three quarters. Verify the section reopens and solid exports retain the whole body.
- [ ] Preview print overhangs for a chosen build direction and limiting angle using the display mesh. Exclude bed contact and check that flipping a recessed lid changes which faces are flagged.
- [x] Save the current model view as PNG from the document menu. The image uses the viewport resolution, camera, visible geometry and current appearance. The export journey compares the image with the displayed canvas in both themes.
- [ ] Offer explicit PNG dimensions and a transparent background alongside viewport-size export. Check framing and resulting pixel dimensions on a README image of the bishop.

**Acceptance criterion** — you can fillet the four vertical edges of a plate, then change the plate
size and the fillets survive. The printer export page reports real checks and produces
an STL derived from the current history.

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

**Status** — In progress

Named timeline groups and the first multi-body workflow have shipped. The
**Locating plate and pin** example exercises a cut crossing two solids. The
**Listening room** example uses four independently visible bodies. Each body can be named,
isolated, styled and translated from its timeline chip. In **Punch and die**, Combine cuts the plate and keeps the punch for a later Move.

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

Split Body supports plane-based splits. Through-all extrude cuts support linear and circular patterns. Other feature patterns, mirror sources beyond through-all cuts and additional splitting tools remain open. Loft and sweep remain deferred until a real part needs them.

- [x] Linear body pattern along world X, Y or Z. Count includes the source, pitch is signed and each copy has a stable body ID.
- [x] Circular body patterns around a world axis through a pivot. A full turn spaces each instance once. A partial sweep includes its endpoint. Copies keep their IDs through count edits.
- [x] A second world direction turns a linear body pattern into a grid. Each direction has its own pitch and count, with a limit of 256 instances including the original. Row and column identify each copy through edits and reopening. The Drum pad sampler example lifts one coloured pad from a 4 × 3 bank.
- [x] Pattern a through-all extrude cut around a world axis on the same target body. The Bolt-circle flange example drives every instance from one editable hole diameter. The cut step’s menu starts the pattern.
- [x] Pattern a through-all extrude cut along a world axis with signed pitch. The Pocket enclosure lid repeats one rounded vent and reports the first instance that misses the target.
- [x] Mirror a through-all cut on its original target across a world or named datum plane.
- [x] Mirror a patterned through-all cut, including its seed. The two vent rows in Pocket enclosure follow changes to the pitch, count and source slot.
- [x] Pattern a reflected through-all cut alone or include its original as a pair on the same body.
- [ ] Evaluate other feature mirror sources such as blends and ribs.
- [x] Mirror Body across a world or earlier datum plane. The reflected copy has its own body ID and follows edits to the source and plane.
- [ ] Mirror selected features onto a target body.
- [x] Create a named datum axis from a straight edge. The worker resolves the edge on its owning body at that point in history. The axis has a visibility chip and a replacement-edge action.
- [x] Use an earlier datum axis for circular body and cut patterns, including the axis position as the rotation pivot.
- [x] Skip individual linear cut stations. The Pocket enclosure omits station four for a connector and mirrors the surviving cuts.
- [ ] Extend skipped stations to circular cut and body patterns. Preserve surviving instance IDs across count edits, undo and reopening, and diagnose downstream references to a skipped body. Evaluate every-nth exclusions once single skips work.
- [x] Use a cylindrical face to define a rotation axis for a circular pattern or revolve. Follow the bore centre after a diameter edit on Bolt-circle flange and offer repair if the cylinder disappears.
- [ ] Extrude an open sketch chain as a thin wall. Try a constant-thickness partition in the Pocket enclosure and report corners where the offset intersects itself.
- [ ] Pattern bodies and supported features along a path. Define spacing and orientation along the curve and preserve instance identities when editing an arc of enclosure clips.
- [x] Datum points follow a solved sketch point and its support into model space. They have a visibility chip and a source picker for repair.
- [ ] Construct a plane normal to a curve at a chosen point using its local tangent. Use it as the support for a sweep profile.
- [ ] Define a datum plane tangent to a cylindrical face at a picked location. Use it for both a sketch and a cutaway, then change the shaft diameter and check that the plane follows the surface.
- [x] Angle a datum plane from a starting support around an earlier straight-edge datum axis.
- [x] Construct a plane through three earlier datum points. Pick order sets the origin, X axis and normal. Coincident or collinear inputs diagnose the plane and its dependent sketch.
- [x] Revolve around a straight model edge or an earlier datum axis. Add a 3D axis
      candidate to the model picker and surface lost-axis and invalid-profile errors
      in the form.
- [x] [Fastener hole placement study](../work/fastener-holes.html) with body-first placement on a sectioned enclosure. Select the body in model view, choose Hole, then pick the centres. The preview shows the drilling diameter and depth in the chosen body.
- [x] Body-first Hole feature with coplanar sketch-point centres, editable M3 clearance and tap-drill presets or a custom diameter. Through all cuts one target body. Blind depth starts at the surface under each centre. The enclosure journey covers two post heights, retargeting, a missed cut, editing and reopening.
- [x] Hole supports counterbores and countersinks using the [Editable section](../work/hole-head-seats.html) controls. The Pocket enclosure lid uses four Ø6.4 × 2 mm counterbores around M3 clearances. Recesses reaching the underside at a selected centre block Apply.
- [ ] Once profile/path references are stable, sweep a section along a cable route and loft between two or more closed sections. Use the smallest representative part to verify exact output and downstream face references.
- [ ] Add helical paths around an axis, then sweep a profile for a spring or modelled thread.
- [ ] Build a stiffening rib from an open sketch line up to the surrounding walls. Evaluate wrapping a closed profile onto a cylinder, then a cone, for raised or recessed lettering.
- [x] **Combine.** Select an existing target and tool in the feature popover. Join, Cut and Intersect preserve the target ID. Keep tool preserves the tool ID and appearance. Consume ends the tool at this step. Later steps that need it report the missing input. The same editor previews new and existing steps.
- [x] **Plane-based Split Body.** A world plane or earlier named datum divides one body into two independently addressable solids. The datum owns its offset. Each half retains its identity when the plane moves. A failed split leaves the original body available and reports the error.
- [x] Split an enclosure blank at a planar model face. The split follows the seating face as it moves. Reselect repairs a lost reference and both halves keep their IDs.
- [ ] Try body tools and a cutting surface swept from a sketch edge for Split Body. Offer retaining either side or both, and recovery when the tool changes.
- [x] **Move body.** Preview exact world X, Y and Z translations and edit them later in history. The step references the same body (`→`).
- [x] **Copy Body by translation.** Choose Copy in the Move editor. The original stays in place and the new chip owns the translated copy.
- [x] Import a single STEP solid as a body with a stable ID and a self-contained
      source in the .cad document. Use it as a kept tool in Combine.
- [x] **Rotate bodies.** Move and Copy take a signed angle and world X, Y or Z axis through a specified XYZ pivot.
- [x] **Align planar faces.** Move or copy a body so its selected face opposes a stationary face at a signed clearance. Upstream changes rebuild the placement.

### Enclosure features

- [ ] Study a paired lip and groove on the Pocket enclosure seam. Pick the case and lid, edit one clearance, then section the result and check both bodies after a width change.
- [ ] Add a paired snap hook and catch. Build on the paired-body workflow and verify that the two features stay registered after changing the seam.
- [ ] Add screw bosses with a pilot hole, optional ribs and root fillets, and support pads for a board. Trial editable, material-specific defaults for wall thickness, draft and clearance on two enclosures.

### STEP import and appearances

- [x] Store each editable document once in IndexedDB. A tab restores its own active ID. Revision-checked transactions protect concurrent edits and deletions. Exercise migration, quota failure and switching between imported boards with the Wristle fixture.

- [x] A STEP history step owns the source and produces a regular body. Read the part’s root colour when supplied. An explicit body appearance overrides it, and Default restores the source colour. The Pocket enclosure PCB exercises both lid and case cuts.
- [x] Inspect a multi-solid file and import one placed solid. The Wristle browser trial checks repeated part placement and the board’s identity and colour through a kept cut and editable-file round trip.
- [x] Import several selected parts as independent body outputs of one step. Keep names, placements and colours, derive stable output IDs, and check a downstream clearance cut after reopening.
- [x] [Profile the populated Wristle PCB and its 10-solid fixture](TESTING.md#populated-pcb-import-benchmark) on example open and saved-document reload.
- [x] Cache display meshes and picking references for unchanged imported assembly parts across a reload. See the [Wristle measurements](TESTING.md#saved-assembly-display-cache).
- [ ] **Replace the source of a STEP import.** Pick revision B of the Wristle board, including one moved switch and one removed part. Preserve matched output IDs and dependent cuts, identify lost references, retain the previous geometry on a failed import and make replacement undoable.
- [ ] Trial a persistent imported B-rep cache if STEP reading and exact solid preparation remain a bottleneck. Compare against the display-cache baseline and keep the embedded STEP as the portable source.

### Face painting and surface appearance

- [ ] **Study the whole painting workflow first.** On a wooden cabinet with one painted face and a two-colour imported part, try painting one or several faces, previewing a finish, and clearing an override. Compare entering from a face selection and from the body appearance chip. Make it clear whether the colour comes from the source file, body or face.
- [ ] Implement the chosen workflow as one feature. Save face overrides on stable references, support undo and reopening, and check which faces keep their finish after a fillet, cut or move. Include directional finishes such as wood grain and brushed aluminium in the study, with scale and orientation.
- [ ] Check the exchange boundary with the same two-colour part. Verify STEP face/body colour round trips; assess material metadata, image data and surface coordinates on a real file before scheduling any reader/writer or texture dependency changes.

### Components and motion in the graphical editor

- [ ] **Compare contexts before choosing one.** Prototype the same task in the modelling workspace and in a separate assembly/motion context: ground an enclosure case, fasten its PCB, hinge its lid, then edit the lid and return to the same pose. Compare selection, timeline focus and the transition between editing a part and moving its instance. Repeat with two instances of one furniture part to see whether editing one definition and placing each copy feels clear.
- [ ] **Ground and fasten.** Use the chosen interaction for a first component slice. Give each occurrence its own stable ID and placement while sharing its part geometry. Ground the case in world space and fasten the PCB to it.
- [ ] **Drag and play one joint.** Give the lid hinge angular limits and a sliding button travel limits. Drag to either stop, then play, pause, scrub and loop a saved joint motion. Restore the design pose and selected history step on exit. Use occurrence transforms so dragging a lid does not regenerate the part on every frame.

Nested assemblies, linked mechanisms and assembly STEP exchange follow in [M8](#assemblies-largest-structural-gap).

### Parametric gears and gear trains

- [ ] **Create a gear.** Start with an external involute spur gear. Enter tooth count,
      module, pressure angle, face width and bore in one form. Preview the pitch circle
      and finished teeth, then apply. Reopening the timeline step lets the user change
      those values and rebuild downstream features.
- [ ] **More gear types.** Add internal spur gears, helical gears and bevel gears in
      slices. Each gets the inputs its geometry needs, such as helix angle and hand
      for a helical gear. Verify tooth geometry and meshing against a reference pair
      for each type.
- [ ] **Lay out a gear train** once gears can be separate bodies. Pick a driver, add a
      mating gear or idler, and preview pitch circles, shaft centres, rotation directions
      and the overall ratio. Changing a tooth count updates the layout. A three-gear
      example should show that an idler changes the output direction relative to a
      two-gear pair while preserving the ratio magnitude.

### Timeline: bodies and groups

The [workspace](mockups/01-history.html) defines the shell and the
[timeline contract](showcase/TIMELINE.md) defines its interactions. The workshop timeline includes the step cursor, drawing-based
reorder, anchored insertion and group management.

- [ ] Play back the build one timeline step at a time. Try the Mitre bishop with step names as captions and optional sketch drawing. Restore the original history cursor, camera, selection and open editor on exit.

- [x] A New body extrude or revolve creates an independent body. Its creator ID
      and eye survive editing, rollback and file round trips.
- [x] Join, Cut and Intersect target one body. Losing that body reports an error
      and offers reselection. An intersecting cutter leaves adjacent bodies intact.

- [x] Selecting a body chip highlights its solid at the current history position. Rename and isolate work from creator and reference chips. Ending isolation restores the saved eye states.
- [x] **Multi-profile New body extrude.** Disconnected profiles produce independent solids. Each output has its own body controls. The Gauge pins example covers a profile edit and a Move of one output. [Body identity](decisions/0009-profile-body-identity.md)
- [ ] **Remaining multi-output interactions.** One step can produce a set of bodies; disjoint results
      stay separate and shared-edge results fuse. Steps show bodies, sketches and planes,
      each with its type dot. Two chips stack. Three or more share one count pill and an anchored
      scrollable list. Returning from a body editor restores its row and scroll position. Body/sketch/plane chips are selectable things: selecting one
      highlights it in 3D and opens its popover. The chip owns rename (double-click) and
      the **eye split control**; visibility is never a footer command. Only the
      body-creating step owns appearance (document data). Consumed bodies strike through
      their name only; lost bodies show ink, a dotted rule and `!` with reselect/open
      sketch, and recovery **offers follow-the-merge** (never automatic). Body ids must be
      namespacable later as `componentId/bodyId`.
- [x] Assign colour, material and finish independently by stable body ID. The locating plate retains its appearance after its counterbore and when reopened.
- [x] Split halves inherit their source appearance and accept independent overrides.
- [x] A translated copy inherits its source appearance and accepts independent overrides.
- [x] Combine references its target (`→`) and records a kept (`→`) or consumed (`−`) tool. A disconnected result leaves both inputs intact and surfaces an error.
- [x] Extrude Join and Revolve Join require one connected result. Failed joins preserve the target and offer New body in the editor.
- [x] Named groups persist contiguous feature IDs and dissolve singletons. Group edits use document undo. [ADR 0007](decisions/0007-timeline-groups.md)
- [x] **Group interactions.** Named, collapsible groups of related history steps; a bracket across the
      members, a stack chip when collapsed (mark + name + count; **no peek**), collapse
      always allowed (if the cursor is inside, it moves to the end with no active step,
      as on a background click). A drawing dropped onto an adjacent step groups it.
      A legal gap reorders. A group-edge member can lift out at the header.
      Keep groups contiguous and dissolve singletons. The name opens rename/disband
      independently of disclosure, even when collapsed. Disband keeps order and supports undo.
      Pattern/mirror/offset are sketch objects listed in the sketch step's detail, not
      timeline rows.
- [x] A missing body input has a dotted repair chip on its dependent step. It opens the source sketch or creating step, or the feature editor to choose a replacement. Restoring the original output restores its references.

## M7 — Parameters

**Status** — Planned

- [ ] Named parameters with units; `Expr` evaluation + dependency ordering
- [ ] Expression editing on every dimension field
- [ ] Parameter table UI, rename with reference updates
- [ ] Show which dimensions and features use a parameter and jump to each from the table. Promote an existing dimension to a named parameter and use it to drive the case and lid.
- [ ] Cycle detection with a clear error
- [ ] Use a named parameter across several features, starting with enclosure width and lid clearance. Add named configurations that override parameter values on the same history. Check that editing a shared feature fixes both the compact and wide case. M8 can then supply parameter overrides per inserted occurrence.

- [ ] Import and export a parameter table as CSV or JSON once expressions and units round-trip. Preview name, unit and expression errors before applying a revised enclosure-size table as one edit.

## M8 — Assemblies and other later work

**Status** — Deferred

Assemblies and joints, drawings, STEP assembly import, curved-face sketches, sheet metal,
collaboration, plugin API.

### Assemblies (largest structural gap)

Extend the [M6 component and motion workflow](#components-and-motion-in-the-graphical-editor) once it has been exercised on an enclosure and on repeated parts.

- [ ] Extend component insertion to nested assemblies and reusable STEP parts. Preserve the instance identity and placement conventions established in M6.
- [ ] Preserve each part’s body appearances when inserting it into an assembly.
      Repeated instances initially share the source part’s materials and textures.
- [ ] Once rotary joints exist, drive a gear-train assembly by turning one shaft.
      Use the gear relationships from M6 to turn its mating gears at the expected ratios.
- [ ] Rigid Group: fix a set of components together
- [ ] Capture Position / Snapshot: record and restore component positions
- [ ] Assembly `TopoRef` addressing across instances; stable references through snapshot
      and rigid-group edits
- [ ] Expose named faces, axes and connector frames on a reusable part. Let an occurrence override the part's parameters and let another part reference its exposed geometry. Diagnose circular dependencies.
- [ ] Export the occurrence tree and placements to assembly STEP once we have stable occurrence IDs. Check repeated instances, names and colours on reimport.

- [ ] Place sized standard hardware as reusable components. Store part number and revision on the definition. Export a flat or nested bill of materials to CSV with occurrence quantities and purchased assemblies. Check one lid, four screws and one populated PCB.
- [ ] After density and occurrence placement are available, report inertia and principal axes for a component or assembly. Verify a repeated part at two known offsets against a hand calculation.

### Linked assembly motion

- [ ] **Solve linked mechanisms.** Add cylindrical, planar and tangent mates, gear ratios and copies that retarget their mates. Use two coupled gears and a cam follower to evaluate solver support for dragging, playback and conflicting constraints. Reuse fit inspection to locate interference at a chosen pose.
- [ ] Stop a moving joint at first contact. Swing the Disqo lid past a tall board component and locate the first touching pair, including a collision between two otherwise clear sampled poses.
- [ ] Model a belt and two timing pulleys, then drive their joints from pulley tooth counts. Check belt position, rotation direction and speed ratio after changing the driven pulley.
- [ ] Create an exploded assembly presentation with camera and occurrence-position keyframes. Return to the assembled pose after playback and preserve the design placements on save.

### Other M8 work

- [ ] Import DXF and SVG outlines as editable sketch curves and export sketch lines, arcs and circles as native DXF entities. Round-trip a board outline at known dimensions, including its mounting-hole diameters.
- [ ] Clean up an imported sketch outline. Preview duplicate curves, slivers and nearly coincident endpoints at a user-set tolerance. Repair a board outline with a small gap and doubled arc in one undoable edit, and check the enclosed area and hole count.
- [ ] Support mesh exchange for printing and viewing. Trial 3MF and glTF mesh-body import plus coloured 3MF and GLB export. Check dimensions on a printable part and placements and appearance on the room example.
- [ ] Hand off selected bodies to a slicer. Reopen a downloaded 3MF and check that the case and lid retain separate objects, colours and millimetre scale. Evaluate direct slicer launch on platforms with a supported handoff.
- [ ] Preserve a multi-plate print layout across a design revision. Place a case and lid on separate plates, revise the lid and export just its plate. Check object identity, orientations and the untouched case placement against the full layout. The Orbit project publishes both a full layout and a revision containing only changed parts. [Orbit exchange trial](SOLIDCRAFT_AUDIT.md#end-user-video-and-a-public-assembly-benchmark)
- [ ] Compare an imported revision and an edited body at a chosen tolerance. Show where the surfaces deviate and report which differences have an exact volume. Try a revised lid with mostly coincident faces.
- [ ] Exercise sheet-metal rules with a flanged tray. Specify thickness and bend allowance, unfold it and check the flat dimensions and bend lines in DXF.

- [ ] Produce orthographic SVG and DXF views, including optional hidden and tangent edges. Check projection and physical scale on a dimensioned part before adding batch drawing export.
- [ ] **Automatic drawing generation.** Generate a first sheet from a selected part with aligned standard views, scale, a populated title block and hole callouts derived from the model. Let the user move views, choose dimensions and add notes. Try a shelf side with two rows of shelf-pin holes. Change the hole spacing, regenerate the sheet and check that callouts follow the holes, manual notes survive and the 1:1 PDF still works as a drilling template. [Drawing workflow reference](PHYSCAD_AUDIT.md)
- [ ] **Cabinet cut list and sheet layout.** Derive panel sizes, thicknesses and quantities from assembly occurrences. Lay panels on stock sheets with a kerf allowance and grain direction. Add a shelf, regenerate and check the count and layout while preserving the assembled model. A printable cut sheet is useful for a table saw before any CAM integration. [Viewer workflow in the PhysCAD audit](PHYSCAD_AUDIT.md#launch-video-and-viewer-comments)

- [ ] Extend the shipped sketch, datum and individual body eyes to constraints, construction,
      dimensions and opacity. Individual bodies already support temporary isolation. Design the remaining controls
      before bolting it onto the timeline/panel (deferred design pass).

## M8.5 — Scripted features and AI access

**Status** — Deferred

Goal: a deterministic escape hatch for geometry, plus a stable machine interface to the
whole app. A complicated sketch should be typable or AI-generated instead of clicked;
the same commands should generate demo parts and drive recordings without pixel-level
automation.

The design decision is in **ADR-0005**; this is the delivery checklist.

### M8.5.0 — Command/query layer (prerequisite)

**Status** — Deferred

Begin implementation after the core graphical editor is complete. An optional earlier design study may explore how to open a step's source and return to its dialog. Leave the file-format changes, command API, editor/compiler and agent integration for this milestone.

- [ ] Write downloaded `.cad` files as strict JSON with two-space indentation. Check that changing one dimension produces a readable diff and that compact and formatted documents reopen identically.
- [ ] Separately evaluate JSON5 input for comments and trailing commas, including what happens to comments on re-export. Keep strict JSON output interoperable.
- [ ] Start the command API with one existing sketch or extrude. Preview an edit addressed by stable step ID, apply it as one undoable change and return rebuild diagnostics.

- [ ] `core/commands`: serializable, versioned commands for every document mutation the
      UI performs (draw/constrain/dimension, extrude, edit, suppress, reorder, delete,
      undo transaction). The UI dispatches commands; headless/AI uses the same schema.
- [ ] Commands return `{ doc, solved, regions, diagnostics, events }`; queries expose the
      document, active feature, regions, rebuild status and ephemeral UI state.
- [ ] Deterministic ids and transaction/merge keys; one gesture = one undo entry. Units
      (mm) and angles (degrees) stay at the boundary, as in the UI.
- [ ] Generate a capability manifest + command reference from the schema so AI is
      grounded in supported operations and limits.
- [ ] Add semantic geometry queries over feature ownership, surface/curve type, plane and direction. Resolve a query such as “circular edges on this step's top face” against the current prefix and report ambiguous or lost matches.

### M8.5.1 — Code view and replace (first user-facing slice)

**Status** — Deferred

- [ ] A `code` action on a sketch/extrude opens a **full-stage source sheet** (like the
      sketch editor; not a permanent sidebar) with a summary + quiet `cancel` + primary
      `apply` footer, matching the interaction contract.
- [ ] Generate canonical builder code from the feature's JSON: points/curves/constraints/
      dimensions for a sketch; sketch/regions/height/direction/operation/end for an
      extrude. Stable ids/names so an unmodified apply is a no-op.
- [ ] Parse/evaluate without committing, show diagnostics inline, and apply as one undo
      entry. Preserve ids where possible; remap downstream region refs or fall back to
      auto with a visible diagnostic.
- [ ] Invalid code keeps the last good body and the editor open; it never commits.
- [ ] Optional: store the last applied source as metadata (not executed) so it can be
      reopened; mark it stale when the feature is edited by hand. Schema bump + migration.
- [ ] Round-trip tests: every fixture feature → code → same JSON and same solid.
- [ ] Map a timeline step to its source range and back. Edit an existing step, reopen its regular dialog, change a value there and regenerate the source. Extend the sketch/extrude trial to the bishop's revolve and the lid recess.
- [ ] Compare **TypeScript snippets** with JavaScript plus generated type declarations. Trial API completion, diagnostics and source mapping on the same edit. Measure browser download size, startup and compile cost before choosing the editor/compiler. This choice is independent of the JSON document format and JSON5 import.
- [ ] Offer an external editor and coding agent a versioned file workflow over the same builder API. Specify how to preview/apply a saved edit, preserve feature IDs, and handle simultaneous file and dialog edits. Add source breakpoints mapped to the history cursor once source ranges are stable.

### M8.5.2 — Scripted features

**Status** — Deferred

- [ ] A `script` feature type stores versioned source + inputs; source is the truth, output
      is derived and cached by hash. Derived geometry is read-only; editing the source is
      the only edit. No dual source of truth.
- [ ] Isolated deterministic runtime (worker or sandboxed iframe; no DOM, kernel, network,
      filesystem, clock or nondeterministic randomness; time/memory limits). Choose the
      sandbox with a separate dependency ADR; do not run user/AI code on the main thread.
- [ ] Failed scripts are per-feature diagnostics: skip the feature, keep the last good
      body, and say which script failed and why.
- [ ] Builder API covers sketches first (points, curves, constraints, dimensions), then
      extrude/booleans; later sketch layout operations and feature patterns.
- [ ] Deterministic ids from source hash + call order; a script edit invalidates its cache
      and downstream features rebuild in order.
- [ ] Let a reusable scripted feature declare its inputs, dialog and preview. Trial a PCB standoff and a vent grid. After the API and runtime are versioned, allow projects to pin and share packages of features, parts and assemblies, including gears.

### M8.5.3 — AI bridge and demo runner

**Status** — Deferred

- [ ] **Start a model from a description.** Offer a text input when starting a part.
      For example, “Make a chess bishop 60 mm tall with a diagonal notch.” Generate a
      preview with named, editable sketches and features using the M8.5.0 command layer.
      Show the dimensions assumed by the generator. The user can revise the prompt,
      accept the part and continue modelling directly on its timeline.
- [ ] Use the workshop examples as acceptance cases. Generate a recognisable bishop and
      a geometrically different part from their descriptions, change a driving dimension
      by hand and reopen the saved `.cad`. Both parts must rebuild without contacting the
      AI again. If the requested geometry exceeds the supported commands, identify the
      missing operation in the preview.
- [ ] Expose query/apply/run over an opt-in local-only bridge (MCP or loopback HTTP); in
      development also a `window.cad` handle. Clients never touch the kernel directly.
- [ ] A text console/command palette uses the same commands; selection and active feature
      can be inspected and set as explicit UI state, not guessed from the DOM.
- [ ] AI-generated code lands in the same source sheet for preview/review before `apply`;
      no silent commits. The manifest, current document and diagnostics are available to
      the client as structured data, not screenshots.
- [ ] Scenario files: command list + camera keyframes + waits. A headless runner builds a
      `.cad`, captures screenshots, and drives Playwright video for demo parts.
- [ ] Trial-build an edit to an existing model before writing it. Review a source diff and two images at the same camera pose with body count, bounds and volume changes. Accept or revert the edit as one transaction whether it came from the editor, an agent or MCP.
- [ ] Offer headless rebuild and export over the same commands, starting with STEP, STL and PNG. Add SVG/DXF after projected drawings, and batch outputs by named configuration after M7.
- [ ] Capability manifest + examples, so AI can discover features, limits and error
      recovery instead of hallucinating. Every command remains undoable and replayable.

**Non-goals for v1:** arbitrary network/filesystem access from scripts; a plugin
marketplace; exposing OCCT handles; pixel-coordinate automation.

## M9 — Limitations and deferred work

This section catalogs limitations. Promote an item to a delivery milestone when a
real part needs it, with numeric tests and an ADR for any change to a design decision.

### Sketch entities and tools

- Ellipses, parabolic/hyperbolic arcs, general conics and general B-splines/NURBS. The
  solver has no entity for these; approximate with lines/arcs until promoted.
- Trial cubic Bézier first using the installed solver's `E_CUBIC` and an exact profile-to-kernel path. Follow with through-point splines and editable ellipses once their constraint and profile representations are supported. Verify round-to-round tangency with the installed solver and drag projection; defer unsupported combinations until the necessary binding is available.
- Free 3D sketch entities and 3D constraints; the document and solver are 2D-plane.
- Sketch text needs font outlines that form valid profiles with holes. Start with straight labels for cuts and extrudes, then fit text along a path. M5 can ship tracing images independently.
- Divide an edge into N segments after M5 split-at-point.
- Full sketch offset is part of M6.0; offset faces is the separate M5 step.

### Features, bodies and assemblies

- Loft and sweep; a 3D sweep also needs the free-3D-curve work above.
- Draft, multi-face Press/Pull/thicken, holes/threads, helix features.
- Feature patterns and mirror, and body and swept-surface tools for Split Body (M6).
- Drawings, STEP assembly import, sheet metal, curved-face sketches, collaboration and a plugin API
  (M8).
- Full projection/import of arbitrary solid geometry; M4 projects the supporting face
  boundary, picked body faces and picked body edges (the `include 3D`/intersect/
  project-to-surface suite remains here).
- Assemblies and joints (M8).

- Evaluate zebra stripes, curvature and draft-angle inspection on a blended or moulded part. Test what surface derivatives the installed kernel exposes before scheduling implementation.
- Evaluate editable FreeCAD interchange on a small supported feature history. Compare the rebuilt shape with the source and offer a named geometry fallback when a feature cannot be translated. Assess reader dependencies here.
- Trial Fusion migration on a copy of the Disqo design. Compare direct F3D/F3Z import with transfer through a Fusion add-in. Inventory sketches, constraints, features and occurrence placements that remain editable, and report any geometry-only fallback or lost references.
- After mesh import, trial recognition of planes and cylinders as editable B-rep faces. Compare dimensions and surface deviation on a known faceted part and report ambiguous regions on a scanned mesh.
- Once modelled threads and printable export exist, trial an export-only thread clearance on a mating pair. Verify the exported fit and that the editable design retains its nominal dimensions.

### Dropped

Sketch scale · sketch extend · arc-length/tangent-distance/
ordinate dimensions · primitive bodies · silhouette split · replace /
delete face · boundary fill · stitch/unstitch/simplify · direct modeling without history.

### Open design questions

- **Visibility toggles:** show/hide sketches, bodies, constraints, construction,
  dimensions; isolate/opacity as one coherent surface.
- **Assemblies:** component/occurrence model and `TopoRef` addressing across instances.
- **Projection grammar:** projection feature, sketch import or view transform.


### Native iPad app trial

After the graphical browser app is proven in regular use, trial a native iPadOS app. Take one editable part through sketching with Apple Pencil, orbiting with touch, timeline edits, save/reopen in Files and STL export. Use that trial to decide which document, history, solver and kernel code can be shared and which interactions benefit from native controls.

## M10 — CAM

**Status** — Deferred

Revisit when there is a CNC machine or a specific machining project to design for. The current priorities are printable parts, woodworking mockups, and room and furniture layouts.

- [ ] **Manufacturing setup.** Select the finished body or assembly occurrence, define stock, work origin, tool axis and units, then choose a cutter and clearances. Reference the design by stable IDs and mark affected operations stale after an upstream edit.
- [ ] **Assisted CAM setup.** Once a manual setup works, study which choices can be proposed from a selected face and stock dimensions, and which belong in a reusable machine or shop preset. Try two sizes of a cabinet hinge jig. Inspect the proposed stock, origin, orientation and clearance against the clamps, edit one value, then carry the accepted setup into toolpath simulation. [Multi-setup reference](PHYSCAD_AUDIT.md#where-there-is-already-a-plan)
- [ ] **First 2.5D milling operation.** Use a flat enclosure blank with one closed pocket. Generate depth passes and cutter-centre paths for a flat end mill. Verify pocket depth, wall allowance, cutter reach and clear retracts against the stock. Add contours and drilling once the pocket works.
- [ ] **Simulation before machine output.** Preview cutting and rapid moves, simulate remaining stock, and flag gouges or fixture collisions. Evaluate available offset/path libraries against the pocket fixture before choosing CAM dependencies.
- [ ] **Postprocessing.** Start with one documented three-axis controller dialect. Export G-code with explicit units and work coordinates, and compare the posted motions to the simulated toolpath. Additional machines and operations follow a verified first post.
- [ ] With a target machine, compare two setups for the same pocket and fixture. Carry the remaining stock into the second setup, check travel and spindle/feed limits, and compare estimated cycle times with a measured run.

## Risks

| Risk | Mitigation |
| --- | --- |
| `brepjs` is young and its API may churn | Pin the version; keep the kernel adapter thin; keep `replicad` as the fallback (ADR-0001) |
| Topological naming edge cases | `TopoRef` + geometric hints from day one; the lost-support surface (reselect/open sketch/revert) is in place; heavy tests around booleans and blends |
| Rebuild latency | Prefix cache, debounce, one rebuild at a time, generation-based cancellation |
| OCCT memory leaks | Disposal discipline (`withScope`) and rebuild/eviction stress coverage |
| WASM bundle size (8 MB + ~21 MB) | Lazy-load both after first paint; gzip/brotli; loading state |
| GPLv3 obligations | Publish source; include the license and a link to it in the app (an About/help surface is still open) |

## Definition of done (every milestone)

1. `npm run verify` and `npm run e2e` pass.
2. New behaviour has tests (numeric assertions for geometry).
3. Works after reload: the persisted document rebuilds identically.
4. No new `any`, no kernel imports outside `core/kernel`, no OCCT calls on the main thread.
5. `docs/PLAN.md` checkboxes updated; new decisions recorded as ADRs.
