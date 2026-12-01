# ADR-0006: Offset Faces v1 is a checked planar/prismatic push/pull

- Status: **accepted** (v1 scope; extended to slanted planar, blind/partial
  cylinders and shelled bodies), 2026-11-10
- Contract: [`docs/showcase/OFFSET_FACES.md`](../showcase/OFFSET_FACES.md)

## Context

M5's remaining modelling feature is **Offset Faces**: move selected faces by a distance for
tolerance/fit and wall adjustments. The 2026-11-02 design audit counted 11 real uses, all
tolerance/fit ("tolerance for glass", "pcb-tolerance", "gasket tolerance", "enlarge
battery space"). It is the third most-used modelling feature after extrude and chamfer.

The kernel has no local face offset:

- `offset(solid, distance)` offsets **every** face. In the spike it also returned a
  **shell**, not a solid (`getSolids === 0`, `getShells === 1`).
- `offsetFace(face, distance)` returns a **surface** (one face, zero volume).
- `thicken(face, distance)` and `boss`/`pocket` build the same prism as a face extrusion;
  `boss`/`pocket` take a single wire and therefore lose holes.
- `extrude(face, vector)` accepts a planar face with inner wires, so it preserves holes.

The design study prioritises planar and cylindrical faces, then adjacent/disjoint sets,
then the tangent chain and general curves. A general local offset would need an upstream
OCCT operation or a full face-replacement/sewing rebuild. That is not available, so v1
takes the slice where a face sweep is exact.

## Spike results

A 40 × 30 × 12 plate with a Ø12 through hole (the example plate's topology), volume
13042.831974 mm³, top face area 1086.902664 mm²:

| Operation | Result | Bounds | Validity |
| --- | --- | --- | --- |
| Top face +5 (extrude face, fuse) | 18477.345296 (+5434.513322) | z 0…17 | valid, 12 faces |
| Top face −5 (extrude face, cut) | 7608.318651 | z 0…7 | valid, 7 faces |
| +X face +5 (fuse) | 14842.831974 (+1800) | x −20…25 | valid, 11 faces |
| Bottom face −5 (outward fuse) | 18477.345296 | z −5…0 | valid |
| Top + +X, both +5 | 20277.345296 | x −20…25, z 0…17 | valid, 16 faces |
| Top −20 (cut through all) | empty/multi-body | — | rejected |

The single-face cases are exact, including a face with a hole. Two limits make the
unchecked prism unusable:

1. **Adjacent selected faces leave an L-shaped step.** Top + +X +5 gives
   `base + topArea×5 + sideArea×5`, missing the 5 × 5 × 30 corner (750 mm³) that a true
   two-face offset contains.
2. **Non-prismatic adjacency leaves an undercut.** Filleting the four *top* edges
   (radius 4) and then offsetting the top face +5 keeps the old fillet where it was and
   adds a narrower straight cap: the cylindrical faces stay centred near z ≈ 10.44
   instead of moving up with the face. The result is valid and has the same volume as a
   taller rounded box, so a volume assertion alone cannot catch it.

## Decision

Implement **Offset Faces v1** as a checked planar/prismatic push/pull, plus a full
cylindrical hole/boss slice:

- `OffsetFaceFeature` (schema v12) stores `faces: TopoRef[]` and a signed `distance`.
- Resolve each face on the source prefix and require it to be **planar**.
- Require all selected normals to be **parallel**. This makes independent prisms exact
  for top + bottom, opposite walls and coplanar sets. Non-parallel sets are refused.
- Require the sweep to preserve every adjacent surface: a planar neighbour's normal must
  be perpendicular to the move; a cylindrical neighbour's axis must be parallel to it.
  This accepts plain walls and vertical-edge fillets, and rejects top-edge fillets,
  slanted/drafted walls and other free-form neighbours.
- Sweep the face by the signed distance and fuse (out) or cut (in). The face's inner
  wires are part of the swept profile, so holes survive.
- Reject an empty result, a result that is not a single solid, an invalid solid, and a
  no-op. The last good preview stays visible.
- Re-derive roles geometrically, carry the moved face's role to the face at its new
  plane, and name any new faces under the feature so the step highlight and downstream
  refs work.

### Cylindrical slice

A single **full 360° cylindrical wall** is rebuilt with a concentric cylinder/tube:

- radius and hole/boss sign come from the face axis and `normal · radial`;
- a through hole is enlarged with a larger cut cylinder and shrunk by fusing an annular
  tube between the new and old radius;
- a boss is grown with a larger cylinder and shrunk by cutting an outer annular tube;
- the face must be full (`area ≈ 2πrh`) and a hole must span the body (through only);
  partial cylinders and blind holes are visible errors;
- the new wall keeps the old role, matched by its axis and new radius;
- `TopoRef.hint.radius` and `radialSign` drive the `Ø old → new` readout.

The UI follows the design study: select faces, `offset face` chip, a UI-only draft with
the face list, `MeasureField` distance, out/in direction, live preview, `apply` as a
history step, live edit and baseline-restoring `cancel`. The preview error is inline and
disables `apply`.

## Same-domain merge spike (2026-11-08)

`unifySameDomain` via the raw kernel does merge the faces the boolean splits at the old
boundary:

| Shape (top face +5) | Boolean result | After unify |
| --- | --- | --- |
| 20 × 20 × 10 cube | 10 faces | **6 faces** |
| 40 × 30 × 12 plate with a hole | 12 faces | **8 faces** |
| 60 × 40 filleted plate with a hole | 20 faces | **13 faces** |

Volume and `isValid` were unchanged in all three. The hole wall still splits into two
cylindrical faces on the plated cases.

**Isolation workaround (shipped).** Calling `unifySameDomain` directly on the offset result
corrupts a later fuse on the same cached prefix: a second fuse from the same base returned
`isValid === false` (volume still plausible), even though the input base still validated.
The worker therefore serialises the result through BREP, unifies that independent copy,
adopts the merged shape back into brepjs, and disposes the copy. The cached prefix is never
touched, and a second fuse from it stays valid.

Face counts through the worker: the example plate's top offset keeps **7** faces (12
before the merge), the side offset keeps **7**, and the vertically filleted plate goes
20 → **12**. A cube stays six. The raw unify bug is still worth reporting upstream; the
BREP copy costs one serialise/deserialise per offset result but is invisible at this size.

The bug reproduces through the **raw `occt-wasm` API alone** (box, one vertical fillet,
`unifySameDomain`, then a second `fuse` from the same base returns `isValid === false`).
It is therefore not in `brepjs`, and `opencascade.js` is a different OCCT-to-WASM project
that this repo does not use. File it against `occt-wasm`; only an upstream C++/OCCT test can
say whether the binding's handle ownership or OCCT's `ShapeUpgrade_UnifySameDomain` is at
fault.

## v1.5 extensions (2026-11-10)

The v1 checked sweep stays the reference path for the cases it already handles.
The following slices were added without a general local-offset kernel:

- **Slanted planar neighbours.** A convex planar face with planar neighbours is
  rebuilt as a ruled loft between its old and moved boundaries. Each moved
  vertex is the intersection of the moved face plane and the two adjacent
  planes. Holes are translated through straight or parallel-cylindrical walls.
  Outward and inward both use the same tool; the existing boolean, validity,
  coalescing and role paths run unchanged. Non-convex outer loops are rejected.
- **Blind full cylinders.** The tool uses the wall's axial extent, pads only the
  open end, and requires the closed end to be a planar cap.
- **Partial cylinders with planar radial caps.** The two generatrix edges give
  the angular span; an annular sector is revolved around the same axis and the
  boolean extends the fixed radial caps. This supports partial bosses and holes.
  Tangent-capped partial cylinders (fillets) still reject.
- **Shelled bodies.** A planar inner/outer wall follows the same paths; the
  tested inner wall thickens into the cavity and stays one watertight shell.
- **Draft hint.** The pre-offset source boundary is dashed and each selected face
  gets a normal arrow, both derived from the ghost mesh.
- **Diagnostics.** The rejection names the blocking neighbour (slanted wall,
  top-edge fillet, partial cap, curved face, blind cap, ...) and a workaround.

**Tangent top-edge fillets are deliberately not moved in place.** Doing so would
rebuild the blend and change the feature graph; the supported workflow is to
place the offset before the fillet in history (or edit the fillet after it).
That is a history/feature decision, not a local offset variant, and is left for
a separate ADR. The same applies to tangent-capped partial cylinders. General
curved surfaces (cone/sphere/torus/B-spline) and adjacent non-parallel selected
faces still need a real local-offset/sewing kernel operation.

## Alternatives considered

1. **Whole-solid `offset()`.** Moves every face; returns a shell in this kernel. Rejected.
2. **`boss`/`pocket` compound helpers.** Single wire, so a face with holes loses its
   hole. Rejected.
3. **An unchecked face prism.** Rejected: it silently makes a boss/cut instead of an
   offset at adjacent faces and tangent fillets.
4. **A general local offset.** The correct full solution, but it needs an upstream
   `occt-wasm` API or a face-replacement/sewing rebuild. Deferred until the cylindrical
   and multi-face cases justify it.

## Consequences

- v1.5 supports planar faces with prismatic or slanted planar neighbours, full and
  partial cylindrical walls with planar radial caps, blind cylinders with planar caps,
  and planar inner/outer walls on a shelled body. General curved faces, tangent-capped
  partial cylinders (fillets) and adjacent non-parallel selected faces are visible errors.
- The cylindrical hole/boss rebuild uses a concentric cut/tube or annular sector; no
  whole-solid offset is involved.
- The draft shows the dashed source-face boundary, the normal arrows, and true
  added/removed boolean-difference meshes over a faint ghost of the whole pre-offset
  body. The tangent-chain helper and adaptive adjacent ceiling are still open.
- Tests assert volume, bounds, validity and the hole; failure tests cover a tangent-capped
  partial cylinder and an inward collapse. The multi-face L-step and undercut are rejected
  by the adjacency checks.


## Extension for turned parts and face sets

A full revolve retains its exact generating section and subsequent extrude cuts and joins.
A complete face can be identified by its surface family, area and centroid.
Offset the generating line or arc, intersect it with its neighbours, revolve
the edited section, and replay those tools. Reject an ambiguous match, a vanished
wall or an invalid result. The stored document uses the same face references
and signed distance. Adjacent planar sets follow their supporting planes
through intermediate solids. Full cylinders use the annulus between their own
planar rims. The [example audit](../OFFSET_FACE_AUDIT.md) records the limits.
