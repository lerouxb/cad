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
| U1 | `occt-wasm` / `brepjs` | Local face offset / face replacement on a solid | Planar sweep, ruled loft for slanted planar neighbours, cylindrical sector; unsupported cases are visible errors | Released in [occt-wasm 5.26.0](https://github.com/andymai/occt-wasm/releases/tag/v5.26.0). Bore and gasket trials passed. Single-wall selection on a tangent chain can also move the opposite wall. |
| U3 | `slvs` 3.3.0 | No dedicated circle–line constraint in the installed binding | A helper contact point and radius line solve the full-circle case. Shared-endpoint arc–arc has a native primitive. | Native circle–line support merged upstream. [SolveSpace #1492](https://github.com/solvespace/solvespace/issues/1492) · [PR #1828](https://github.com/solvespace/solvespace/pull/1828) |
| U4 | `slvs` | Collinear primitive | One document `collinear` constraint maps to `parallel` + point-on-line | Native collinear constraint (or an exact helper) |
| U5 | `slvs` | Robust handling of invalid constraint arguments | The adapter validates types and re-instantiates the module; bad arguments still abort the WASM instance | Return an error and keep the instance usable. [SolveSpace #1766, open](https://github.com/solvespace/solvespace/issues/1766) |
| U6 | `slvs` | Conic/ellipse constraints | Ellipses/conics are out of scope for the sketch UI | Conic entity + constraints if the solver adds them |
| U7 | `three.js` | `LineBasicMaterial.linewidth` is ignored by WebGL | Use `Line2`/`LineSegments2` for thick screen-space marks | No upstream need; recorded so nobody tries linewidth again |

## Details

### U1 — selected-face offsets

The app pins `occt-wasm@5.26.0` and `brepjs@20.28.5`. The kernel exposes selected-face offsets with history. The following app-level constructions preserve the meaning of existing one-wall edits:

- planar/prismatic sweep when the sweep preserves the neighbours;
- a ruled loft for convex planar faces with slanted planar neighbours;
- full/partial cylindrical sectors with planar radial caps;
- blind cylinders with planar caps;
- complete faces of a full revolve by editing its line/arc section and replaying supported extrusion tools;
- a side wall of an extruded line/arc outline, including sketch rounds, with later extrude cuts and joins replayed.

The December 7 trial used the dimensions of **Enclosure clearance gauges** and the signed values recorded in Disqo. These are representative solids. The original Fusion B-reps were not inputs to this run. Reproduce it with `node scripts/trial-selected-offsets.mjs`. [Trial](../scripts/trial-selected-offsets.mjs) · [Fusion inputs](FUSION_AUDIT.md#offset-faces)

| Selection | Measured result of the released binding |
| --- | --- |
| Glass pocket, one cylindrical wall at −0.20 mm | The 6.00 mm bore radius became 6.20 mm. Stock volume fell by 22.9965 mm³ over the 3 mm pocket depth. The returned history identified one successor. A second −0.05 mm edit on it produced a 6.25 mm radius. |
| Clipped gasket, eight walls at −0.15 mm | Every wall moved inward by 0.15 mm along its normal, including four oblique walls. Each pick resolved to one successor. Volume fell from 448.0000 to 424.7100 mm³ and the resized tool cut a valid pocket. |
| One straight wall tangent to rounded corners | Selecting only the +X wall of a 20 × 18 mm rounded rectangle moved **all four sides** inward by 0.15 mm. The resulting solid was valid. A downstream feature using the opposite wall would move unexpectedly. |

Retain the current single-wall behaviour. Before routing existing edits through `offsetFacesWithHistory`, compare all affected faces with the requested set. A future explicit tangent-chain pick can preview the additional walls. [Release](https://github.com/andymai/occt-wasm/releases/tag/v5.26.0) · [Issue #600](https://github.com/andymai/occt-wasm/issues/600)

The earlier sewing trial established that six matching faces of a 20 × 25 × 30 mm box sew into a valid 15,000 mm³ solid. Filleted offsets still warrant independent validity checks. [Related OCCT report](https://github.com/Open-Cascade-SAS/OCCT/issues/1706)

### U3/U4/U5 — slvs gaps

- **Shared-endpoint arc tangency works in 3.3.0.** Two arcs joined at (5, 0) solved with `C_CURVE_CURVE_TANGENT`. Adding the constraint removed one degree of freedom and brought the two centres into line with the contact. Our selection, adapter and drag rules still need to expose it.
- **Full-circle to line tangency uses a solver-only contact in 3.3.0.** A solver-only contact point on both the line and circle, with the contact radius perpendicular to the line, solved with centre-to-line distances of 5 and 8 mm for those respective radii. The upstream native constraint has since merged. Its constant is absent from both the runtime exports and declarations of our installed package. [SolveSpace #1492, closed](https://github.com/solvespace/solvespace/issues/1492) · [PR #1828, merged](https://github.com/solvespace/solvespace/pull/1828)
- **Collinearity** already works through parallelism plus point-on-line. The installed binding has no dedicated collinear primitive. No matching open SolveSpace request was found.
- **Recoverable argument errors** remain an upstream request. The app validates arguments before they reach WASM. The upstream report covers the native library terminating its host on invalid input. [SolveSpace #1766, open](https://github.com/solvespace/solvespace/issues/1766)

## Not upstream

These are our decisions or our remaining algorithms, not dependency gaps:

- **Tangent top-edge fillets in place.** Moving a blend changes the feature
  graph and downstream fillet refs. The supported workflow is to insert the
  offset before the fillet in history, or edit the fillet after it. This needs a
  feature-graph ADR, not an upstream kernel change.
- **Mixed offset selections.** Adjacent planar selections have a supported rebuild path. Trimmed blends and mixed surface sets still have limits. [Offset audit](OFFSET_FACE_AUDIT.md)
- **Draft view.** Revolve accepts an in-plane line, straight model edge or an earlier datum axis. Remaining interaction work belongs in the [draft view contract](showcase/DRAFT_VIEW.md).
- **Adaptive adjacent slider ceiling and tangent-chain selection helper.** UX
  work, not blocked upstream.
- **Multi-body, assemblies, patterns, mirrors, drafts, lofts/sweeps, splines,
  text, drawings, expressions.** Product scope in `PLAN.md` / `NEXT_STEPS.md`.

## Mining this list

When picking an upstream contribution, prefer an entry with a minimal
reproduction and a clear API shape. U1 tracks adoption of the released selected-face binding. U5 has an open solver report. U3 tracks a merged upstream improvement and a tested local construction.
U2 was resolved upstream. [Merge ownership and regression coverage](decisions/0006-offset-faces.md).
