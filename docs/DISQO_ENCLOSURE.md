# Can I build the Disqo enclosure here?

The Pocket enclosure and Wristle enclosure fit examples cover the case, lid and populated PCB. The original component placements and eleven tolerance edits still need a replay against the Fusion assembly. Evidence reviewed 6 December 2026. [Fusion audit](FUSION_AUDIT.md) · [Workshop examples](../src/core/doc/workshopExamples.ts) · [Example journeys](../e2e/examples.spec.ts)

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

A sketch-plane trial opened an XZ sketch through the Pocket enclosure, switched on Slice and drew an 8 × 3 mm rectangular switch window on a 1 mm grid. The rectangle formed one closed profile. Finishing the sketch restored the full view with the same camera, visible bodies and solid volume. The window stayed a sketch until a cut was requested.

A second trial imported an 8 mm³ asymmetric STEP mounting tab, rotated it about an off-centre pivot and cut the case with its datum-mirrored copy. Moving the datum by 1 mm changed the removed volume from 7.5 to 3.5 mm³ after reopening. The Wristle PCB trial distinguished two instances of the same resistor at their supplied positions among 152 solids. Selecting the board produced a 37 × 37 × 0.71 mm solid. A kept cut in a 3 × 5 mm gauge removed 10.65 mm³. Reopening preserved the cut, board identity and source colour. These trials used the installed dependencies. The original component placements, rigid group and clearance edits still need a trial against the actual Disqo geometry.

The board and SW1 housing have since been imported together and reopened after a kept cut in a test block. Separate tests cover a standoff following a moving end face and a PCB aligned to a ledge with 1.5 mm measured clearance. The **Wristle enclosure fit** geometry study brings those operations together with a removable lid. Four annular posts seat the board underside. The example imports all 152 placed solids from the populated PCB. The exact intersections below are for the unmodified trial case and lid after re-opening and STEP export. Volumes over 0.000001 mm³ count as interference. Zero-volume pairs within 0.000001 mm count as contact.

| Enclosure body | Interference | Volume | Touching without overlap | Clear pairs |
| --- | --- | ---: | --- | ---: |
| Case | SW1 · solid 5 | 0.77416 mm³ | Wristle PCB and SW1 · solid 4 (housing) | 149 |
| Lid | U4 · solid 1 (ESP32 module) | 18.52013 mm³ | None | 151 |

The editable **SW1 surround relief** and **U4 lid recess** cuts give each former interference about 0.20 mm clearance. The lid recess leaves 0.955 mm of its original 1.5 mm thickness. After reopening and exporting, all 152 lid pairs are clear. The case has 151 clear pairs and one designed board contact, verified separately at each of the four standoffs. These dimensions are trial allowances. **View options → Inspect → Fit check** repeats the check on a chosen body at the current history step. Each overlap reports its volume. Locate isolates its STEP component for inspection. Fit check can recall a saved section and colour the intersection of each overlapping solid with the cutting plane. The Wristle example includes slices through the switch surround and lid underside.

The separate **Enclosure clearance gauges** study uses representative PCB, glass, gasket and battery dimensions. Its measured gaps are recorded in the [offset audit](OFFSET_FACE_AUDIT.md).
