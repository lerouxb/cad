# Autodesk Fusion audit

The original inspection answered a practical question: which Fusion features did the Disqo enclosure actually use? A comparison with today's editor helps decide which of those operations still need an end-to-end trial.

## Evidence

On 2 November 2026 the read-only Fusion MCP inspection of `Disqo / rounded-square` counted 113 timeline steps, 14 sketches and 17 components, with nothing suppressed. The case component contained both the case and lid. Purchased parts arrived as component inserts. Counts below are transcribed from that inspection. Timeline groups and occurrences are different kinds of records, so the columns need not sum to 113. [Original inventory at commit 06d9c21](https://github.com/lerouxb/cad/blob/06d9c219ce566c4e16cc96e81959f32a3fc5551e/docs/showcase/BACKLOG.md)

| Recorded feature | Count |
| --- | ---: |
| Sketch | 14 |
| Extrude | ~38 |
| Offset Faces | 11 |
| Chamfer | 6 |
| Combine | 6 |
| Fillet | 5 |
| Construction plane | 4 |
| Mirror | 4 |
| Rectangular pattern | 2 |
| Circular pattern | 1 |
| Shell | 1 |
| Split Body | 1 |
| Move (free) | 1 |
| Component insert | 6 |
| Rigid Group | 1 |
| Snapshot / capture position | 2 |
| Timeline group | 10 |

## Native design inspection — 6 December 2026

**Revision 48** opened in Fusion with the marker after entry 111 of 113. Positions below are one-based as displayed with the saved group expansion state. Entries 112 and 113 were rolled back. Fusion reported 14 timeline groups, ten collapsed and four expanded. It reported 37 component definitions across the design, 15 direct occurrences under the root and 106 occurrences including nested parts. The November counts above are retained with their original scope.

### Offset Faces

Every recorded distance is negative. The table gives Fusion's distance expression, the affected body, and the face geometry Fusion still exposes for that feature at the saved marker. Later features can split or consume earlier faces. A zero in this column means the original selection cannot be reconstructed from its surviving faces alone.

| Step | Feature | Target in Fusion | Offset (mm) | Surviving faces at step 111 |
| ---: | --- | --- | ---: | --- |
| 12 | tolerance for glass | case / body | −0.20 | 0. Immediately follows the glass-space Combine. |
| 43 | pcb-tolerance | pcb / Body11 | −0.23 | 11 planes, including four oblique faces. |
| 47 | enlarge battery space for tolerance | case / body | −0.50 | 2 planes, normals +Z and +X. |
| 50 | enlarge LRA space for tolerance | case / body | −0.50 | 2 planes, normals +Z and −X. |
| 52 | enlarge speaker space for tolerance | case / body | −0.50 | 3 planes, normals +Z, −X and +X. |
| 82 | extra tolerance in lid for display | case / lid | −0.10 | 8 planes with normals along X or Z. |
| 88 | OffsetFaces9 | case / lid | −0.30 | 4 planes with opposing X and Z normals. |
| 91 | space out the display walls to be bigger than the display | case / lid | −0.15 | 3 planes on the lid after the display walls were joined. |
| 100 | OffsetFaces14 | case / body | −0.10 | 1 plane, normal −Y, in the PCB clip group. |
| 106 | gasket tolerance | gasket / Body1 | −0.15 | 8 planes, including four oblique faces. |
| 111 | interlocking lid tolerance | case / body | −0.25 | 8 planes, including four oblique faces, after subtracting the interlocking lid. |

The PCB tolerance changes a body in the local `pcb` component. It precedes insertion of the externally linked populated PCB at step 84. The gasket tolerance likewise changes the gasket before it cuts the case. Good first replay cases are the two perpendicular battery walls and the oblique gasket perimeter. Test the signed change, the downstream boolean and the resulting clearance. Current offset coverage is measured on the app's own examples. [Offset audit](OFFSET_FACE_AUDIT.md) · [Disqo build trials](DISQO_ENCLOSURE.md)

### Mirrors and patterns

For patterns, Fusion exposes the input *family*, layout and suppressed stations at the saved marker. For mirrors, the evidence below comes from the original station's surviving faces, their bodies, and their overlap with earlier features' faces. Those matches establish which geometry was repeated. Where the source picker is unavailable, selecting a body, a group of features or the same faces by hand can produce similar geometry.

| Step | What repeats | Layout and evidence |
| ---: | --- | --- |
| 28 | **Feature pattern** on the case. All six surviving source faces match step 27, `nut-insert-space`, a −1.6 mm blind extrude cut. | 4 stations around construction axis Y, 360°, all enabled. |
| 59 | The two button side holes in the case. Both surviving source faces match step 58, a cut ending at an entity. | Mirror across XY. Two cylindrical faces survive on the mirrored side. |
| 66 | One finished button. The eleven source faces on `button` span the main shaft, stopper, chamfer, gasket space and cap fillet. | Mirror across XY. Fusion also reports a linked case-side mirror at this same timeline entry. |
| 67 | The original button **and its first copy**. The source station has eleven faces on `button` and eleven on `Body2`. The reflected faces lie on `Body3` and `Body4`. | Mirror across YZ to make the second pair. |
| 75 | **Body pattern** of the completed pogo pin, `Body1`, including its fillets. | Construction axis X, ten stations at −2.54 mm spacing. Stations **4–7** are suppressed, leaving six pins. |
| 78 | **Feature pattern** for the press-fit holes on the case. Step 77 is the preceding to-entity cut named `pogo pin press fit hole`. Its source face no longer survives at this marker, so the feature name and sequence are the available evidence. | Construction axis X, ten stations at +2.54 mm spacing. Stations **4–7** are suppressed here too. Five repeated cylindrical walls survive. |
| 101 | The PCB clip on the case body. Its seven source faces match two joined extrudes, the chamfer and the offset at steps 97–100. | Mirror across YZ. The two joins contribute one and four faces respectively. The chamfer and offset contribute one each. |

For a faithful enclosure, prioritize patterned **blind and to-entity cuts**, matching omissions on body and cut patterns, and repeating a feature with its dependent details. The current flange and vent examples exercise through-all cuts. [Workshop examples](../src/core/doc/workshopExamples.ts)

### Assembly placement and capture

Fourteen of the fifteen top-level occurrences have identity placement. The exception is the externally referenced `wristle-pcb:1`. Its origin in the root frame is **(42.7313, 2.9800, −44.6313) mm**. Its local +X points along root −X, +Y along root −Z and +Z along root −Y. Reproducing only the translation would put the board in the wrong orientation.

| Step | Assembly evidence |
| ---: | --- |
| 84 | Component Insert brings in `wristle-pcb:1`. The timeline also shows local component occurrence entries, including `case:1`, `pcb:1`, `buttons:1`, `pogo-pins:1` and `gasket:1`. The six visible occurrence entries include both kinds. |
| 85 | `Rigid Group 1` contains the linked board occurrence and 91 descendants (92 occurrences in total). The group contains no enclosure occurrence. Fusion reports zero joints and zero as-built joints in the root assembly tree. None of the 15 top-level occurrences is grounded. |
| 86–87 | Two capture-position entries, `Position3` then `Position4`. The saved occurrence transform above is observed after both. Their individual transforms are recorded in the [historical inspection](#earlier-findings-resolved-by-rollback). |
| 112 | `Move2` targets the **lid body** inside `case`. Its free-move matrix specifies +1 mm along Y with no rotation. It is after the saved marker and does not contribute to the observed pose. |

The closest assembly trial is a populated board that keeps its internal placements while the whole board is rotated and positioned inside the enclosure. The PCB's internal rigid group and the case-to-board transform are separate requirements. The Wristle trial imports 152 placed solids, identifies two interferences and verifies the relief cuts. [Enclosure trials](DISQO_ENCLOSURE.md) · [Assembly roadmap](PLAN.md#m8--assemblies-drawings-and-exchange)

### Extrude dialog settings

A follow-up read of the open revision 48 document inspected the definitions behind the **Start**, **Side 1** and **Side 2** fields on each component’s extrudes. At the end of this read Fusion reported marker 93 and unsaved changes. This is a separate observation from the saved-marker inspection above. The query did not move the marker or save the document.

Of 51 component feature records, 49 exposed both a start and a first extent. **23 started from an entity**, including eight with nonzero offsets. Another 22 started on the profile plane and four on an offset plane. Ten first extents ended at an entity, 33 used distance and six were symmetric. One feature also used a to-entity second side. Component records can include linked features, so these counts do not measure unique timeline commands.

| Fusion feature | Start | End |
| --- | --- | --- |
| Cut space for display (14) | Profile plane offset +2.5 mm | Face reported as lid at marker 93, −1.75 mm. At the historical boundary the body was named `body`. |
| Add lid standoffs (26) | Body face, −1.3 mm | To entity, zero offset. Fusion did not return this target at the observed marker. |
| Nut-insert-space (27) | Body face, −2.5 mm | Distance −1.6 mm |
| Side button poky bits (41) | PCB body face, +0.8 mm | Symmetric distance setting 0.45 mm |
| Main button shaft (61) | Profile plane | Side 1 distance 1.5 mm. Side 2 to a body face, +0.8 mm. |
| Battery body | Body face, `-(1 mm + 4.3 mm)` | Distance −4.3 mm |

The Nut pocket ring trial proves that the blind depth repeats. To reproduce the original feature, its start must also follow a separately picked face. The display recess and button shaft give signed end-offset tests in both directions. [Extrusion limits](PLAN.md#m4--sketch-supports-and-extrusion-limits)

### Signed fields and arithmetic

Fusion returned 48 negative evaluated parameters out of 283 at marker 111. The twelve signed Offset Faces selections are detailed above. The other negative fields are listed here using the expressions as stored in the design.

| Fusion field | Negative values in revision 48 |
| --- | --- |
| Extrude distance / datum offset | Plane7 (`-2.5 mm`), display body (`-0.75 mm`), strap pin main cavity (`-6 mm`), cut bottom wall for pins, parts & cable space (`-1 mm`), cut top wall for symmetry (`-1 mm`), cut space for pcb to rest (`-1 mm`), nut-insert-space (`-1.6 mm`), cut excess space above pin cavity wall for display cable (`-1.3 mm`), cut a tiny bit of extra space for the display cable (`-0.2 mm`), form interlocking lid (`-1 mm`), cut space for screw heads & washers (`-1 mm`), Extrude47 (`-0.3 mm`), nut body (`-1.2 mm`), pcb body (`-0.8 mm`), esp32 pcb antenna (`-0.8 mm`), esp32 module (`-2.4 mm`), lcd connector (`-1 mm`), side button bodies (`-1.6 mm`), battery body (`-4.3 mm`), screw body length (`-7.5 mm`), cut out screw cross (`-1 mm`), button space for gaskets (`-1.5 mm`). |
| Extrude start offset | add lid standoffs (`-1.3 mm`), nut-insert-space (`-2.5 mm`), pcb body (`-0.5 mm`), battery body (`-( 1 mm + 4.3 mm )`), LRA body (`-1 mm`), speaker body (`-1 mm`), button space for gaskets (`-0.3 mm`), pogo pin base shaft (`-0.2 mm`). |
| Extrude end offset | cut space for display (`-1.75 mm`). |
| Extrude taper | cut out screw cross (`-15 deg`). |
| Move rotation | Move1 (`-42.0 deg`). |
| Pattern spacing | more pogo pins (`-2.54 mm`). |
| Sketch offset | strap (`-0.5 mm`). |
| Sketch offset | gasket (`-0.75 mm`). |

The `buttons` sketch uses `d1198 / 4`. Other dimensions refer directly to earlier parameters, including `d24 = d27` and the chain `d1230 = d958 = d957`. The battery extrude uses unary negation and unit-bearing addition. Numeric inputs in the app currently persist evaluated numbers. The editable expression and its parameter dependencies belong to the [parameter milestone](PLAN.md#m7--parameters).

### Combine options

At marker 93, the case component exposed seven Combine records. All seven used **Cut**, retained their tool bodies and had **New component** off. Five refused to return target or tools without rolling back. The interlocking-lid cut returned target `body` and tool `lid`. The gasket cut returned target `body` and an empty tool collection, so its original tool remains unverified. Marker and modification state were identical before and after the read. The six Combines in the older inventory and seven component records in this read have different scopes.

### How to audit another feature family

1. **Start with the editor fields.** List the choices a user can set, including controls revealed by a mode or a second side. For an extrude, inspect start reference and offset, each side’s extent, target, offset and taper, then operation and participating bodies. Check the installed Fusion API for the corresponding properties. Use a representative Edit Feature dialog to reconcile labels and conditional fields when its inspection is available.
2. **Read every instance, including defaults.** Record revision, marker, component, feature name, mode, expressions with units, evaluated values and referenced entities. Distinguish zero, absent on this mode, empty collection, and access denied. Distinguish component records from unique commands on the timeline.
3. **Group combinations and inspect exceptions.** A frequency count finds common workflows. A rare combination can still define a requirement, such as the button shaft with a different extent on each side. Follow references to the source face or body when possible. Keep unresolved picks explicit.
4. **Try the edit in our app.** Move a reference, reverse an offset and reopen the model. Record separately whether we can produce the shape, express the original design intent, and preserve it after editing. Only a passing trial establishes the last claim.

Applying the same check to the other extrude fields found two exceptions worth keeping as trials:

- In the screws component, `cut out screw cross` cuts five sketch profiles with **−15° taper**. Of the 49 readable first-side taper values, the other 48 were zero. The button shaft’s second-side taper was zero.
- In the case component, `Extrude47` takes a **B-rep face directly as its profile**. Across the 51 records, 19 returned a single sketch profile, 27 returned multiple sketch profiles, one returned a face and four profile queries were unreadable. The case-body extrude returned 24 sketch profiles.

Operations were readable for 49 records (20 cut, 15 join and 14 new body). Participant bodies were readable for four records and required rollback for 47. Profile counts describe the returned inputs. Exact loop membership and the historical identity of missing targets need further inspection. The follow-up queried native properties read-only, with marker 93 and the existing unsaved state preserved. It did not open the graphical Edit Feature dialogs.

### Historical input inspection

A later pass visited the features in **Disqo / rounded-square, revision 48** with write-enabled Fusion MCP. The document started at marker 111 with its modified flag clear. We rolled immediately before operations to read their inputs and immediately after sketches to read their geometry. Expanding collapsed groups exposed additional entries, including the screw-cross sketch and strap edge round. Feature names below are stable across these reads. Numbered references use the original group layout.

#### Sketch constraints and projections

Across the expanded timeline Fusion returned **15 sketches**, including the trailing `Sketch67` beyond the saved marker. They contained 151 symmetry constraints, 86 coincidences, 34 perpendiculars, 22 horizontals, 19 midpoints, 16 verticals, 12 parallels, ten tangencies, six concentric constraints, three collinear constraints, two equalities, two offsets, one polygon and one rectangular pattern. Fusion reported 70 driving dimensions and two reference dimensions. The two references were a linear dimension in `main` and an offset dimension in `buttons`.

| Workflow | What the actual inputs reveal | Comparison with this app |
| --- | --- | --- |
| Space parallel lines | Of 33 offset dimensions, we inspected the participants of 31 in the first 12 sketches. All 31 measured one **line to another line**. Eight were in `main` and ten in `pcb-parts`. | Selecting two lines currently offers an angle. A point-to-line dimension can give the same distance once the lines are parallel. [Dimension selection](../src/core/sketch/dimensions.ts) |
| Locate round details | All ten tangencies join a **full circle and a line**. Seven belong to `screw-holes`, two to `strap-holes`, and one to `buttons`. The same three sketches use symmetry between pairs of circles about a line. | Our tangent constraint takes an arc and a line sharing an endpoint. Symmetry accepts points or lines. Circle centres plus equal radii can express a symmetric pair. [Solver](../src/core/sketch/solver.ts) · [Selection rules](../src/core/sketch/constraints.ts) |
| Reuse earlier sketches | Of the 77 linked or reference curves in `pcb-outline`, 54 referred to a PCB face, four to body edges and **19 to earlier sketch curves**. The latter were 13 lines, four arcs and two circles across four sketches. Two points in `strap-holes` resolved to body vertices. Other reference points lacked readable sources. | Project stores face or edge references. A line from another sketch, including construction geometry without a matching solid edge, needs its own reference. Our open curved-edge paths are sampled. [Projection records](../src/core/doc/types.ts) · [Projection geometry](../src/core/sketch/projection.ts) |
| Repeat or offset geometry | The battery/speaker sketch has a 10 × 1 rectangular pattern at 2.54 mm pitch. The gasket offsets eight lines by −0.75 mm. The strap offsets two fitted splines by −0.5 mm to produce two control-point splines. | Sketch patterns and closed-loop offsets cover the first two kinds of input. The spline-backed strap still depends on editable spline geometry. [Watch strap sketch](#watch-strap-sketch) |

#### Fillets and chamfers

The expanded history contains **seven constant-radius fillets**. Each has one set, tangent continuity and tangent chaining enabled. The corner solution is split between rolling ball (glass, PCB and pogo pin) and setback (screw head, button cap, strap and case clip). A stored corner setting alone does not establish a visible difference on a single circular edge.

| Fillet | Radius | Selection returned immediately before the feature |
| --- | ---: | --- |
| Round off the glass edges | 0.25 mm | Empty selection returned. Original picks remain unknown. |
| Round the inner corners of the PCB | 0.5 mm | Six straight edges. |
| Fillet the screw head top / button cap fillet | 0.25 / 0.5 mm | One circular edge each. |
| Pogo pin fillets | 0.5 mm | Two circular edges. |
| Strap edge round | 0.25 mm | **Two planar faces** supplied to the edge set. |
| Fillet7, after the clip mirror | 0.25 mm | Twelve straight edges of the case body. |

All **seven chamfers** used one equal-distance set and tangent chaining. The 6 mm case corner chamfer selected four straight edges. The following 2.5 mm edge chamfer selected sixteen. The other five used 0.3–1.5 mm. Our forms support the observed sizes and explicit edge lists. Selecting a face’s boundary and selecting a tangent chain are actionable picking gaps. Setback corner equivalence still needs a geometry comparison on a corner where three edges meet. [Blend feature inputs](../src/core/doc/types.ts)

#### Construction planes, shell and split

| Plane | Historical definition | How it was used |
| --- | --- | --- |
| Plane7 | Offset **−2.5 mm from a profile** in `screw-holes`. | Supports `center-cut`. Our datum can offset a face, world plane or earlier datum. Picking a sketch profile as the source would preserve this dependency. |
| Plane8 | Midplane. Both original operands remained unreadable at the feature boundary. | The feature type alone cannot establish which faces defined it. |
| Plane9 | Offset **+3.5 mm from XZ**. | Splits the case body to make the lid, with Extend splitting tool enabled. This is a world-plane offset followed by a plane split in our app. |
| Plane10 | Midplane between **two planar faces on the lid**. | Our midplane definition already accepts two face references. |

The most consequential difference for the enclosure is **Shell before Split Body**. Fusion shelled the whole case body inward by **2.5 mm**, with sharp offsets, tangent chaining enabled and no outside thickness. Its input collection contained the body itself. The case stayed closed until Plane9 split it. Our shell requires at least one opening face, so splitting an open tray would produce different lid geometry. [Plane and shell definitions](../src/core/doc/types.ts) · [Shell rebuild](../src/core/rebuild/engine.ts)

A kernel trial with the installed `occt-wasm` 5.22.2 exercised the missing sequence. A 60 × 40 × 16 mm box with a 6 mm edge chamfer accepted a −2.5 mm inward offset. Subtracting it produced a valid closed wall with two shells. Splitting 3.5 mm above mid-height produced two valid single-shell halves, 6,889.571 and 10,160.570 mm³. Their volumes summed to the closed wall’s volume. The app still needs a whole-body input, persistent history and an edit/reopen trial.

#### Earlier findings resolved by rollback

- **Offsets.** The expanded timeline returned 12 operations. The glass tolerance selected one cylinder, the battery four planes, the LRA three and the extra display tolerance six. The collapsed nut group contributed a twelfth operation, −0.1 mm on six planar nut faces. The earlier table counts faces that survived to marker 111.
- **Extrudes and Combine.** The historical display recess ended on a planar face named under `body` at −1.75 mm. The standoff start and end both resolved to planar faces on `body`. Across 51 extrudes, 35 participant lists returned one body and 16 were empty. Six of seven Combines returned a tool, including the gasket body at step 109. The glass cut’s tool list remained empty.
- **Mirrors and patterns.** Step 59 picks the side-hole **extrude feature**. Step 67 picks **two bodies**. The PCB clip mirror (101) takes **four features together**, two extrudes, a chamfer and an offset. The pogo press-fit pattern picks the cut feature, while the pin pattern picks the finished body. The second-button mirror (66) still returned an empty input list.
- **Placement.** The PCB was at identity immediately before the rigid group. Position3 put its origin at **(85.4893, 2.9800, −81.3623) mm** and reoriented it. Position4 kept that orientation and moved it to **(42.7313, 2.9800, −44.6313) mm**. These were the only changed top-level occurrence transforms in the sampled matrices.

A separate read after the last inspection verified revision 48, **marker 111** and all 14 original group display states. Fusion marked the document modified during navigation. The scripts made no geometry edits and did not save.

### Watch strap sketch

The root sketch `strap` contains four non-construction cubic control-point splines (52, 49, 43 and 46 control points in Fusion’s evaluated curves). Two construction fit-point splines have seven and eight fit points. The separate `strap-holes` sketch contains five lines and two circles. Today the sketcher supports the mounting geometry. Reproducing the editable strap outline requires multi-span splines. A single cubic Bézier segment is only the first implementation trial. [Sketch curve roadmap](MILESTONE_TRIALS.md#m9--limitations-and-deferred-work)

### Evidence boundary

The read-only queries inspected timeline features, model parameters, returned faces, pattern elements, occurrence transforms and rigid-group members. Fusion requires its timeline immediately before a feature to expose its original input selections. Its enforced read-only context blocked that navigation, and the native importer rejected a temporary standalone archive because this design has an external PCB reference. The saved marker stayed at 111 and the original document remained unmodified. The subsequent [historical inspection](#historical-input-inspection) recovered original operands and capture poses by navigating the timeline with write access. No enclosure geometry was rebuilt for this audit.

The Pocket enclosure example already exercises a 62 to 64 mm case-width change, rebuild, reopen and export. The historical input comparisons identify where that example still differs from the original, particularly its shell sequence and references between sketches. Shape equivalence after upstream edits still needs replay in this app. [Example journey](../e2e/examples.spec.ts)

### How the audit informs the roadmap

Three representative trials now run in the app. Nut pocket ring repeats the blind pocket (28), Enclosure clearance gauges measures the battery and gasket offsets (47 and 106), and Pogo connector omits the same stations in both rows (75 and 78). The pogo trial uses through holes to test registration and omission independently of the original press-fit hole’s end condition. The [lip-and-groove study](../work/enclosure-seam.html) explores how a single clearance control could drive the interlocking seam (111). [Execution queue](NEXT_STEPS.md) · [Disqo build trials](DISQO_ENCLOSURE.md)

The longer-term cases are repeating cuts that end at an entity (58–59 and 77–78), mirroring a finished PCB clip (97–101), and positioning the populated board as a unit (84–87). The linked milestones retain those cases as the queue turns over. [Extrusion limits](PLAN.md#m4--sketch-supports-and-extrusion-limits) · [Feature patterns and components](PLAN.md#m6--more-shape) · [Assembly history](PLAN.md#m8--assemblies-drawings-and-exchange)

The broader [Fusion comparison](showcase/BACKLOG.md) covers tools absent from this particular part.
