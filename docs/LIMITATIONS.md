# Upstream limitations

This file records capabilities the app cannot implement cleanly because a
dependency is missing an operation, has a bug, or exposes an unsafe API. It is
deliberately separate from [`PLAN.md`](PLAN.md) (our milestones) and
[`NEXT_STEPS.md`](NEXT_STEPS.md) (our short-term queue): each entry here should
be actionable as an upstream issue or pull request.

Add an entry when:

- the workaround is a visible limitation, not the intended design;
- the missing piece is in a dependency rather than our code;
- we have a concrete reproduction or API observation.

Do **not** list product decisions here. Those stay in `PLAN.md`, `NEXT_STEPS.md`
or an ADR.

| ID | Dependency | Blocked capability | Current workaround | Upstream opportunity |
| --- | --- | --- | --- | --- |
| U1 | `occt-wasm` / `brepjs` | Local face offset / face replacement on a solid | Planar sweep, ruled loft for slanted planar neighbours, cylindrical sector; unsupported cases are visible errors | Expose a per-face/local offset or face-replacement operation; a high-level `offsetFaces(solid, faces, distance)` |
| U3 | `slvs` | Tangency between two arcs/circles (only arc↔line and cubic↔line are available) | Offer tangent only where the shared-endpoint arc↔line case is valid | Generic tangent constraint that does not require a shared endpoint |
| U4 | `slvs` | Collinear primitive | One document `collinear` constraint maps to `parallel` + point-on-line | Native collinear constraint (or an exact helper) |
| U5 | `slvs` | Robust handling of invalid constraint arguments | The adapter validates types and re-instantiates the module; bad arguments still abort the WASM instance | Return an error instead of `Platform::FatalError`; keep the instance usable |
| U6 | `slvs` | Conic/ellipse constraints | Ellipses/conics are out of scope for the sketch UI | Conic entity + constraints if the solver adds them |
| U7 | `three.js` | `LineBasicMaterial.linewidth` is ignored by WebGL | Use `Line2`/`LineSegments2` for thick screen-space marks | No upstream need; recorded so nobody tries linewidth again |

## Details

### U1 — no local face offset

`occt-wasm@5.22.2` exposes whole-solid offset and offset with history.
Both operate on all faces of the input solid. In `brepjs@20.28.5`,
`offsetFace(face, distance)` takes an individual face and returns a shape.
A local edit also needs the owning solid so it can trim the neighbouring faces.

This blocks a general **move this face and rebuild its neighbours** operation,
including cone/sphere/torus/B-spline faces, tangent top-edge fillets and
tangent-capped partial cylinders. The shipped workaround is deliberately narrow:

- planar/prismatic sweep when the sweep preserves the neighbours;
- a ruled loft for convex planar faces with slanted planar neighbours;
- full/partial cylindrical sectors with planar radial caps;
- blind cylinders with planar caps;
- a side wall of an extruded line/arc outline, including sketch rounds, with later extrude cuts and joins replayed.

**Upstream asks:** a local face offset (OCCT `BRepOffset` face selection or an
equivalent), or a face-replacement/sewing API that lets the caller rebuild the
neighbourhood. A brepjs-level `offsetFaces(solid, faces, distance)` would make
the app-side code much smaller.

### U3/U4/U5 — slvs gaps

- Tangency is only exposed for an arc↔line (or cubic↔line) pair sharing an
  endpoint. Arc↔arc tangency has no primitive, so the UI cannot offer it.
- There is no collinear primitive. The app maps one document constraint to
  `parallel` + point-on-line, which is exact but adds two handles that must map
  back to one id.
- Invalid arguments can abort the WASM instance via `Platform::FatalError`
  (uncatchable). The adapter validates entity types and can re-instantiate, but
  an error return would be safer.

**Upstream asks:** a generic tangent constraint, a native collinear constraint,
and recoverable argument errors.

## Not upstream

These are our decisions or our remaining algorithms, not dependency gaps:

- **Tangent top-edge fillets in place.** Moving a blend changes the feature
  graph and downstream fillet refs. The supported workflow is to insert the
  offset before the fillet in history, or edit the fillet after it. This needs a
  feature-graph ADR, not an upstream kernel change.
- **Adjacent non-parallel selected faces.** A move-face set needs a combined
  vertex solve; independent per-face sweeps are wrong.
- **Draft view: the remaining model-picker polish and controls.** Model profile
  picking (row `pick`/`done`, click/box/lasso, toggle/Shift-add,
  Enter/Escape/Delete, hover, all-region wash, ghosted preview), the overlay
  references/plane quad, framing/presets, the in-plane model axis pick,
  candidate hover/emphasis, the infinite axis line, the partial-angle end
  profile/arc preview and the draggable height arrow have landed; the legacy
  sketch region panel/`profileMode` is removed. Starting a revolve from a sketch step opens the model profile picker. A 3D axis on a model edge
  waits for datum axes in [M6](PLAN.md#m6--more-shape). Existing features offer
  `auto`; new features require an explicit profile.
- **Adaptive adjacent slider ceiling and tangent-chain selection helper.** UX
  work, not blocked upstream.
- **Multi-body, assemblies, patterns, mirrors, drafts, lofts/sweeps, splines,
  text, drawings, expressions.** Product scope in `PLAN.md` / `NEXT_STEPS.md`.

## Mining this list

When picking an upstream contribution, prefer an entry with a minimal
reproduction and a clear API shape. U1 covers local face offset. U3–U5 cover smaller solver improvements.
U2 was resolved upstream. [Merge ownership and regression coverage](decisions/0006-offset-faces.md).
