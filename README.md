# cad

A browser-based parametric CAD app for constrained 2D sketches, exact 3D solids and editable feature history. Pick a step in the timeline to roll the model back, edit its dimensions and rebuild everything downstream.

**Cathedral radio** · An arched cabinet with five grille openings and twin tuning knobs.

![Cathedral radio in the model workspace with its sketch and extrusion history](docs/images/cathedral-radio.png)

**Mitre bishop** · A revolved chess piece with a diagonal through-cut across its crown.

![Mitre bishop with the turned profile and crown cut in the timeline](docs/images/mitre-bishop.png)

Open either part from the **Example** menu and click through its timeline to see how it was built. For a multi-body model, try **Listening room**. Click the reading lamp’s body chip to isolate it, choose a finish, or rename it. Use the console table’s chip to move it by an exact distance along a world axis. Choose **Copy** in the Move editor to place a second reading lamp. The eye beside each chip controls visibility. In **Locating plate and pin**, edit the final counterbore to see which body it cuts.

In **Punch and die**, select **Pierce the die** to edit a real Combine. Choose **Consume**, apply, and select **Retract punch** to see its missing target. Returning to **Keep tool** restores the punch and its retraction.

In **Gauge pins**, one extrude makes two pins. On **Ground pins**, choose the **Large pin** chip, then **Split body…**. The XZ plane passes through the pin’s axis. Apply to keep both semicylinders alongside the smaller pin.

## Run it

```bash
nvm use          # Node from .nvmrc
npm install
npm run dev
```

The first load pulls ~1.6 MB gzip of solver and ~7 MB gzip of OCCT. Both load lazily;
the app shows `solver ready` / `kernel ready` badges when they are up.

```bash
npm run verify   # typecheck + lint + typography audit + unit tests
npm run e2e      # Playwright: exact-volume smoke test
npm run build
```

## What works today

The main stage toggles between the **model** and a full-stage **sketch editor** via the
timeline at the bottom. Sketch mode has a floating tool strip, a DOF pill, and a floating
selection/dimension inspector; there is no permanent sidebar.

- Draw with the **line**, **point**, **rectangle**, **circle**, and **three-point arc**
  tools. Standalone points are real solver geometry (drag, constrain, dimension, edit
  X/Y) but never form a profile on their own. The grid is the snap grid: its step adapts
  to the zoom, accepts any free-form mm value, has a scale bar, and zoom presets are
  fit / 50% / 100% / 200%. Grid and point snapping; axis inference
  adds horizontal/vertical constraints; chains close on their first point. Select two
  adjacent lines to round the corner with a parametric **fillet**.
- Drag points, whole lines, circles, and arcs: the cursor delta is projected onto the
  constraint tangent space, so points slide along lines and circles and lines translate
  (or stretch, if their endpoints are constrained differently). Fully constrained
  geometry refuses to move.
- Dimension distances, point-to-line distances, angles, diameters, and radii; driving or
  reference. Dimension and trim are contextual: select the line/circle/points first, then
  use the selection popover. Applied constraints appear as active chips; click one to
  remove it (H/V, parallel, equal, ...). Double-click a value to edit it inline; drag a
  label along a line or radially. The selection popover also adds
  perpendicular/parallel/equal/tangent/symmetric/midpoint/point-on-
  line/point-on-circle/coincident/fix and toggles construction geometry.
- A selectable fixed **origin and X/Y axes** are always available for constraints and
  dimensions. Select a point to type exact **X/Y** coordinates; the same constraint
  projection as dragging applies.
- Extrude any closed region: a plate, a cylinder from a lone circle, a tube from two
  concentric circles, an arbitrary face with nested cutouts, or a mixed line/arc profile.
  Click filled regions to choose one or more profiles (Shift adds; All, Voids and Auto are
  in the corner panel); selected regions are fused into one body. A hole is selectable
  too: it is the parent's cutout and, when clicked, a positive disk/void profile of its
  own. A line or arc that crosses a circle splits it into selectable faces (a chord
  through a hole yields two plate pieces and two half-disks). Arc edges stay exact
  through the kernel. OCCT runs in a Web Worker; three.js renders the solid with its B-rep
  edges (Z-up, mm). While an extrude is active, its source sketch is drawn on its plane in
  3D as a highlighter mark with an ink centerline (construction dashed), so the sketch
  plane and the one-sided vs symmetric direction are readable.
- Browser saves use IndexedDB. Each tab remembers its open document. If another tab saves the same file first, the app keeps your edits on screen. Choose **Make a copy** or **Download editable .cad** to keep your version.
- Choose **New body** in an extrude or revolve to create an independent solid. Join, Cut and Intersect let you choose a target when several bodies exist. Each body has its own timeline eye. STEP exports include every body at the current history position.
- Choose **Import STEP body…** in the document menu. A single solid opens directly. For a multi-part file, choose a solid, check its position in the model and click **Import solid**. The editable .cad includes the source file and remembers which occurrence you picked. From a body chip, **Move… → Rotate** positions it about a world axis through a pivot. **Mirror body…** keeps an independent reflected copy across a world or named datum plane.
- **Select and delete**: click a curve or point, Shift-click to multi-select, Delete to
  remove. In sketch mode, **B** and **G** marquee-select geometry using the active filter.
  In a model-stage profile pick, box selects fully enclosed regions and lasso selects
  touched regions. Shift toggles and an empty marquee keeps the current selection. Deletion cascades through
  dependent curves/constraints; undo restores it. In the 3D view, hover and click faces
  or edges for a highlighter selection readout; the selection is ephemeral UI state,
  cleared by Escape or a new mesh.
- **Undo/redo** with gesture grouping (`Cmd/Ctrl+Z`, `Shift+Cmd/Ctrl+Z`), `Esc` to cancel a
  draft and clear the selection, `V/L/R/C/A/D` and `T` for tools. While drawing a line,
  **Enter** (or a double-click) finishes the open chain; with no draft, Enter finishes
  the sketch.
- **Split profiles and trim**: region extraction runs on a planar arrangement of the
  sketch, so crossing segments and T-junctions become real faces (two crossing diagonals
  produce four selectable triangles). The trim tool removes the clicked line/arc segment
  between intersections, with undo; constraints that cannot survive a split are reported.
- **A real document**: the sketch, extrude feature and selected regions live in a
  plain-JSON `Doc` with a schema version and migrations. The part autosaves to local
  storage and reopens with the same solid; the extrude height and region selection are
  undoable feature parameters. The ordered rebuild evaluates features on the main thread,
  caches the sketch prefix, and sends the extrude chain to the worker, which caches prefix
  solids and applies new/join/cut booleans with per-feature status. The history is the
  workspace: numbered steps, a selected-step summary line, a draggable parameter popover
  with a summary + `cancel`/`apply` footer, click to edit, double-click to rename, and
  per-feature status/diagnostics. **New sketch** is added from the timeline `+ sketch`
  support popover; **extrude** on the selected sketch starts a draft with no profile
  selected and only creates the history feature when applied. The header’s **example** menu
  opens a cathedral radio, cantilever chair, spoked flywheel or chess bishop. Open a part
  and walk its timeline to see how it was made. In **Pocket enclosure**, edit **Enclosure width**
  to resize the case and lid together. **Board end clearance** sets the extra room at one end
  of the PCB pocket. The green controller board comes from a [single-solid STEP sample](src/core/doc/fixtures/pocket-controller.step). Its two raised components also cut recesses in the lid. Hide the board with its timeline eye to inspect the pocket. Expand **Lid registration** to inspect the two locating keys, or suppress
  **Set lid beside case** to see how the assembled halves meet. To try the sketch layouts, change the
  well spacing in **Watercolour palette**, the finger-hole sweep in **Rotary dial**, or
  drag a source point in the **Mirrored key wings** sketch in **Butterfly winding key**. **Geometry studies** holds the individual
  operation examples. The default plate
  includes a second **Mounting holes** sketch
  with a suppressed through-all cut, plus a suppressed **Center pin** extrude that reuses
  the original sketch's hole region — unsuppress either to see the holes or the cylinder.
  The
  shell follows the paper/ink studies: a document header, one stage status line, a grouped
  text tool line in sketch mode, a contextual selection popover, and one draggable
  parameter popover rather than a permanent inspector.
- Select a face for area and perimeter, or a circular edge for radius and diameter.
  Shift-select a second face or edge for minimum distance and the applicable angle.
  Two circular rims show both clearance and centre spacing.
- Exact volume/face/triangle stats, and e2e tests that check them numerically while
  dragging, dimensioning, drawing, selecting/deleting, and undoing.
- **Carbon print** day/night themes with Instrument Lettering and one
  highlighter colour (yellow, pink, blue, or green). The appearance is saved locally and
  survives reload; it follows the static studies in [`docs/mockups/`](docs/mockups/),
  which are design targets only and are never imported by `src/`.

History supports create/edit, drag-reorder, suppress, cascading delete, and rollback.
Select sketch curves to create a rectangular pattern, circular pattern, mirror, or
closed-loop offset. For **Sketch offset**, pick an edge of a closed outline, choose inward
or outward, and adjust the distance. Miter and round corners are available. Click the
operation’s mark or a generated edge in the sketch to edit it and rebuild downstream cuts.
Sketches can use world planes, planar faces, and offset or midplane datums. Live
projected edges and face boundaries are fixed sketch references. Extrude and revolve
drafts open in the model view with an on-plane source overlay. Constant-size fillet,
chamfer, shell, and supported face offsets are editable history features. The current
rebuild prefix can export STL or STEP.

New solid drafts require explicit profiles. Legacy extrudes can still resolve to the
largest region automatically. Trim supports lines and arcs. See the
[design audit](docs/DESIGN_AUDIT.md) for study-to-app gaps and the [plan](docs/PLAN.md)
for upcoming milestones, including scripted features.

## The stack in one line

TypeScript + React + three.js in the browser; SolveSpace's `slvs` as the 2D constraint
solver; OCCT (via `brepjs` + `occt-wasm`) in a Web Worker as the B-rep kernel.

Because `slvs` is GPLv3, this project is GPLv3.

## Docs

- [`AGENTS.md`](AGENTS.md) — stack, invariants, conventions, commands, gotchas
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — how it works and why
- [`docs/NEXT_STEPS.md`](docs/NEXT_STEPS.md) — the current task queue
- [`docs/PLAN.md`](docs/PLAN.md) — milestone status, acceptance criteria and later work
- [`docs/mockups/`](docs/mockups/) — static paper-and-ink UI studies and visual rules;
  design targets, not application code
- [`docs/showcase/`](docs/showcase/) — sketch pattern/mirror/offset interaction studies
  (M6/M9 targets), also static
- [`docs/decisions/`](docs/decisions/) — architecture decision records
