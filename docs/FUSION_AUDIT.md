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
| 86–87 | Two capture-position entries, `Position3` then `Position4`. The saved occurrence transform above is observed after both. Their individual changes require reading the assembly on each side of the captures. |
| 112 | `Move2` targets the **lid body** inside `case`. Its free-move matrix specifies +1 mm along Y with no rotation. It is after the saved marker and does not contribute to the observed pose. |

The closest assembly trial is a populated board that keeps its internal placements while the whole board is rotated and positioned inside the enclosure. The PCB's internal rigid group and the case-to-board transform are separate requirements. The Wristle trial imports 152 placed solids, identifies two interferences and verifies the relief cuts. [Enclosure trials](DISQO_ENCLOSURE.md) · [Assembly roadmap](PLAN.md#m8--assemblies-drawings-and-exchange)

### Watch strap sketch

The root sketch `strap` contains four non-construction cubic control-point splines (52, 49, 43 and 46 control points in Fusion’s evaluated curves). Two construction fit-point splines have seven and eight fit points. The separate `strap-holes` sketch contains five lines and two circles. Today the sketcher supports the mounting geometry. Reproducing the editable strap outline requires multi-span splines. A single cubic Bézier segment is only the first implementation trial. [Sketch curve roadmap](MILESTONE_TRIALS.md#m9--limitations-and-deferred-work)

### Evidence boundary

The read-only queries inspected timeline features, model parameters, returned faces, pattern elements, occurrence transforms and rigid-group members. Fusion requires its timeline immediately before a feature to expose its original input selections. Its enforced read-only context blocked that navigation, and the native importer rejected a temporary standalone archive because this design has an external PCB reference. The saved marker stayed at 111 and the original document remained unmodified. Exact original face picks, mirror picker families and per-capture pose changes remain open for historical inspection on an independent copy. No enclosure geometry was rebuilt for this audit.

The Pocket enclosure example already exercises a 62 to 64 mm case-width change, rebuild, reopen and export. The exact sketch constraints, extrude starts and ends, and blend edge chains in Disqo remain to be checked. [Example journey](../e2e/examples.spec.ts)

### How the audit informs the roadmap

Three representative trials now run in the app. Nut pocket ring repeats the blind pocket (28), Enclosure clearance gauges measures the battery and gasket offsets (47 and 106), and Pogo connector omits the same stations in both rows (75 and 78). The pogo trial uses through holes to test registration and omission independently of the original press-fit hole’s end condition. The [lip-and-groove study](../work/enclosure-seam.html) explores how a single clearance control could drive the interlocking seam (111). [Execution queue](NEXT_STEPS.md) · [Disqo build trials](DISQO_ENCLOSURE.md)

The longer-term cases are repeating cuts that end at an entity (58–59 and 77–78), mirroring a finished PCB clip (97–101), and positioning the populated board as a unit (84–87). The linked milestones retain those cases as the queue turns over. [Extrusion limits](PLAN.md#m4--sketch-supports-and-extrusion-limits) · [Feature patterns and components](PLAN.md#m6--more-shape) · [Assembly history](PLAN.md#m8--assemblies-drawings-and-exchange)

The broader [Fusion comparison](showcase/BACKLOG.md) covers tools absent from this particular part.
