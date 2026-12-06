# Offset Faces example audit

## Extruded-wall follow-up

Every face of the finished radio and chair was offset individually by +0.25 mm and
−0.25 mm. A pass requires one valid solid and a volume change in the requested direction.

| Example | Faces | Passed both directions before | Passed both directions now |
| --- | ---: | ---: | ---: |
| Cathedral radio | 35 | 11 | 34 |
| Cantilever chair | 22 | 4 | 22 |

The radio’s arched cabinet sides and all five grille slots now work in either
direction. The one remaining failure is the broad rear face at (0, 0, 31.45) mm,
whose curved boundary meets the stepped plinth. It is an end face of the extrusion.
The chair’s bent ribbon and carry slot pass at every tested face.

Across all 23 examples, 623 of the 742 individual signed offsets now pass at
these distances, up from 529. Every previously passing face and direction still
passes. The Watercolour palette and Listening room also gained working offsets.

The browser suite independently checks cabinet, grille and runner volumes, an offset
reusing the original cabinet wall reference, and a grille radius collapse that retains
the preceding solid.

## Baseline and dependency-upgrade audit

Each test started from the final history of a stock example in Chromium. Each distinct selectable face on every body received its own offset step, first +0.25 mm, then −0.25 mm from the original solid. A pass required a successful worker rebuild, one valid solid in the addressed body and a volume change in the requested direction. A face reference includes its history role and geometric hint. For example, the bishop has three individually selectable crown patches with the same role. The status bar counts 18 roles and the audit exercises all 20 face picks.

The same 23 examples and 371 face picks were exercised before and after the geometry changes, with brepjs 20.11.0 and occt-wasm 5.8.1. The count covers these distances and documents. The Bishop foot and Watercolour palette also have independent volume checks in the browser suite.

The dependency upgrade to brepjs 20.28.5 and occt-wasm 5.22.2 reproduced all
742 inward and outward outcomes at the same face locations. All 371 saved face
references and another 11 from an offset rounded plate resolved on the upgraded
kernel. Measured centroids agreed with their saved hints within 0.00001 mm.
Three bishop faces had area differences below 0.0002 mm².

| Example | Faces | Before, both directions | After, outward | After, inward | After, both directions |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cathedral radio | 35 | 11 | 11 | 11 | 11 |
| Cantilever chair | 22 | 4 | 4 | 4 | 4 |
| Spoked flywheel | 47 | 37 | 43 | 43 | 43 |
| Watercolour palette | 23 | 19 | 19 | 19 | 19 |
| Rotary dial | 22 | 17 | 20 | 19 | 19 |
| Butterfly winding key | 28 | 11 | 12 | 12 | 12 |
| Listening room | 44 | 27 | 31 | 31 | 30 |
| Gauge pins | 6 | 6 | 6 | 6 | 6 |
| Punch and die | 10 | 10 | 10 | 10 | 10 |
| Locating plate and pin | 22 | 18 | 22 | 22 | 22 |
| Mitre bishop | 20 | 4 | 12 | 12 | 11 |
| Plate | 7 | 7 | 7 | 7 | 7 |
| Revolve tube | 4 | 4 | 4 | 4 | 4 |
| Revolve half | 6 | 4 | 4 | 4 | 4 |
| Revolve cone | 2 | 0 | 2 | 2 | 2 |
| Revolve stepped shaft | 12 | 10 | 12 | 12 | 12 |
| D-shaped boss | 4 | 3 | 3 | 3 | 3 |
| Blind hole plate | 8 | 7 | 7 | 7 | 7 |
| Chamfered plate | 8 | 8 | 8 | 8 | 8 |
| Top-edge fillet plate | 8 | 3 | 3 | 3 | 3 |
| Shelled tray | 11 | 11 | 11 | 11 | 11 |
| Rounded plate | 11 | 3 | 3 | 3 | 3 |
| Beveled plate | 11 | 11 | 11 | 11 | 11 |
| **Total** | 371 | 235 | 265 | 264 | 262 |

## Limitations recorded before the extruded-wall extension

- **Mitre bishop.** The bottom disk, tapered foot, collar, waist and crown tip can follow the generating section. The slit splits the upper cone into separate patches. Moving the whole section there would also move unselected patches. Its three planar cut faces would need new intersections with the curved crown. Near the foot, the cylinder and its neighbouring round each reach a limit in one direction at this distance.
- **Cathedral radio and Cantilever chair.** Many faces meet sketched rounds tangentially. Moving a straight wall while keeping that round tangent requires trimming or moving the adjoining arc as well. A slot end can be open even when its top lies below the highest point of the body. The diagnostic now identifies its bounding walls. Extending an extruded line/arc sketch profile is a practical next geometry slice.
- **Top-edge fillet plate and Rounded plate.** A face meeting a fillet can require rebuilding the fillet. Inserting the offset before the fillet is the available history workflow.
- **Direction-dependent results.** A small wall can disappear, or a translated line can stop intersecting its neighbouring circle. A valid solid alone cannot establish that the adjoining wall was continued correctly. The worker checks the section joins, final face and volume for turned edits.

## Individual failures before the extruded-wall extension

The table lists every face that failed in at least one direction. Centroids are in model-space millimetres. A dash means the direction passed. Identical failure reasons appear once per row.

<details>
<summary>Show faces and blocking geometry</summary>

| Example | Role and centroid (mm) | Outward | Inward |
| --- | --- | --- | --- |
| Cathedral radio | `extrude:face_3` (-26, -9, 22) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_4` (0, 0, 31.45) | The selected face has a curved outer edge; slanted planar neighbours need straight edges | Same |
| Cathedral radio | `extrude:face_2` (0, -9, 56.55) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cathedral radio | `extrude:face_1` (26, -9, 22) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_25` (-16, -9, 50.59) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cathedral radio | `extrude:face_26` (-18.5, -9, 36.5) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_24` (-13.5, -9, 36.5) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_27` (-16, -9, 22.41) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cathedral radio | `extrude:face_13` (-8, -9, 54.59) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cathedral radio | `extrude:face_14` (-10.5, -9, 38.5) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_12` (-5.5, -9, 38.5) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_15` (-8, -9, 22.41) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cathedral radio | `extrude:face_7` (8, -9, 54.59) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cathedral radio | `extrude:face_8` (5.5, -9, 38.5) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_6` (10.5, -9, 38.5) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_9` (8, -9, 22.41) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cathedral radio | `extrude:face_1` (0, -9, 58.59) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cathedral radio | `extrude:face_2` (-2.5, -9, 40.5) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_0` (2.5, -9, 40.5) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_3` (0, -9, 22.41) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cathedral radio | `extrude:face_19` (16, -9, 50.59) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cathedral radio | `extrude:face_20` (13.5, -9, 36.5) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_18` (18.5, -9, 36.5) | The neighbouring round is tangent to this face | Same |
| Cathedral radio | `extrude:face_21` (16, -9, 22.41) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cantilever chair | `extrude:face_0` (3, 0, 0) | The neighbouring round is tangent to this face | Same |
| Cantilever chair | `extrude:face_15` (-17.73, 0, 3.27) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cantilever chair | `extrude:face_14` (-21, 0, 13) | The neighbouring round is tangent to this face | Same |
| Cantilever chair | `extrude:face_2` (3, 0, 3) | The neighbouring round is tangent to this face | Same |
| Cantilever chair | `extrude:face_3` (-15.82, 0, 5.18) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cantilever chair | `extrude:face_4` (-18, 0, 13) | The neighbouring round is tangent to this face | Same |
| Cantilever chair | `extrude:face_5` (-16.18, 0, 20.18) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cantilever chair | `extrude:face_6` (-1, 0, 22) | The neighbouring round is tangent to this face | Same |
| Cantilever chair | `extrude:face_7` (15.78, 0, 24.15) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cantilever chair | `extrude:face_8` (21.39, 0, 38.34) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Cantilever chair | `extrude:face_10` (18.41, 0, 39.12) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Cantilever chair | `extrude:face_11` (14.08, 0, 26.28) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cantilever chair | `extrude:face_12` (-1, 0, 25) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Cantilever chair | `extrude:face_13` (-18.09, 0, 22.09) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cantilever chair | `extrude:face_3` (20.92, -8.27, 43) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cantilever chair | `extrude:face_2` (21.39, 0, 45) | The neighbouring round is tangent to this face | Same |
| Cantilever chair | `extrude:face_1` (20.92, 8.27, 43) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Cantilever chair | `extrude:face_0` (20.44, 0, 41) | The neighbouring round is tangent to this face | Same |
| Spoked flywheel | `revolve:face_13` (-0.86, -1.27, 0) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Spoked flywheel | `extrude:face_3` (-1.5, 4.6, 0) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Spoked flywheel | `extrude:face_1` (1.5, 4.6, 0) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Spoked flywheel | `extrude:face_0` (8.29, -16.42, 0) | The outer edges could not be ordered into one loop | Same |
| Watercolour palette | `extrude:face_0` (0, -22, 0) | The neighbouring round is tangent to this face | Same |
| Watercolour palette | `extrude:face_3` (-46.01, 0, 0) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Watercolour palette | `extrude:face_1` (46.01, 0, 0) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Watercolour palette | `extrude:face_2` (0, 22, 0) | The neighbouring round is tangent to this face | Same |
| Rotary dial | `revolve:face_0` (0.49, -0.64, 0) | The selected face has a curved outer boundary; slanted planar neighbours need straight edges | Same |
| Rotary dial | `revolve:face_2` (0, 0, 4.49) | — | The offset would remove a face or trim its boundary |
| Rotary dial | `revolve:face_3` (1.19, -1.56, 5) | A neighbouring face is a conical face, whose boundary this offset cannot extend | Same |
| Butterfly winding key | `revolve:face_3` (0, 0, 12.23) | The selected face does not have a simple straight wall on every edge; edit the feature before offsetting it | Same |
| Butterfly winding key | `extrude:face_11` (5.67, 0, 20.96) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Butterfly winding key | `extrude:face_18` (11.03, 2, 29.87) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Butterfly winding key | `revolve:face_4` (0, 0, 20) | The selected face has a curved outer edge; slanted planar neighbours need straight edges | Same |
| Butterfly winding key | `extrude:face_8` (-11.03, 2, 29.87) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Butterfly winding key | `extrude:face_6` (-5.67, 0, 20.96) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Butterfly winding key | `extrude:face_9` (-11.03, -2, 29.87) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Butterfly winding key | `extrude:face_19` (11.03, -2, 29.87) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Butterfly winding key | `extrude:face_12` (10, 0, 23) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Butterfly winding key | `extrude:face_15` (2.8, 0, 31.5) | The neighbouring round is tangent to this face | Same |
| Butterfly winding key | `extrude:face_14` (10.6, 0, 38.82) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Butterfly winding key | `extrude:face_13` (19.57, 0, 28.14) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Butterfly winding key | `extrude:face_5` (-10, 0, 23) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Butterfly winding key | `extrude:face_4` (-19.57, 0, 28.14) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Butterfly winding key | `extrude:face_3` (-10.6, 0, 38.82) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Butterfly winding key | `extrude:face_2` (-2.8, 0, 31.5) | The neighbouring round is tangent to this face | Same |
| Listening room | `extrude:face_5` (-55, 0, 24) | The offset would collapse or twist a corner; reduce the distance or edit the adjacent walls | Same |
| Listening room | `extrude:face_1` (55, 0, -1) | The offset would collapse or twist a corner; reduce the distance or edit the adjacent walls | Same |
| Listening room | `extrude:face_4` (1.77, 39, 23.49) | The offset would collapse or twist a corner; reduce the distance or edit the adjacent walls | Same |
| Listening room | `extrude:face_5` (0, -39, -1) | The offset would collapse or twist a corner; reduce the distance or edit the adjacent walls | Same |
| Listening room | `extrude:face_4` (-29.5, -1.5, 0) | The offset would collapse or twist a corner; reduce the distance or edit the adjacent walls | Same |
| Listening room | `extrude:face_2` (-29.5, 0, 15.87) | The selected face has a non-convex outer boundary | Same |
| Listening room | `extrude:face_11` (-46, -9.5, 7.5) | The neighbouring round is tangent to this face | Same |
| Listening room | `extrude:face_5` (-13, -9.5, 7.5) | The neighbouring round is tangent to this face | Same |
| Listening room | `extrude:face_6` (-15, -9.5, 16.27) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Listening room | `extrude:face_7` (-17, -9.5, 12.5) | The neighbouring round is tangent to this face | Same |
| Listening room | `extrude:face_9` (-42, -9.5, 12.5) | The neighbouring round is tangent to this face | Same |
| Listening room | `extrude:face_10` (-44, -9.5, 16.27) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Listening room | `revolve:face_2` (0, 0, 1.92) | The offset would collapse a neighbouring wall | — |
| Listening room | `revolve:face_3` (0, 0, 2.72) | — | The offset would collapse a neighbouring wall |
| Mitre bishop | `revolve:face_2` (0, 0, 3) | The moved profile no longer meets its neighbour | — |
| Mitre bishop | `revolve:face_3` (0, 0, 5.97) | — | The moved profile no longer meets its neighbour |
| Mitre bishop | `revolve:face_12` (-0.2, 0, 44.28) | The selected face is a revolved face | Same |
| Mitre bishop | `revolve:face_13` (6.65, 0.82, 51.09) | The selected face is a conical face | Same |
| Mitre bishop | `extrude:face_1` (2.98, 0, 46) | A neighbouring face is a revolved face, whose boundary this offset cannot extend | Same |
| Mitre bishop | `extrude:face_0` (-0.9, 0, 42.5) | A neighbouring face is a revolved face, whose boundary this offset cannot extend | Same |
| Mitre bishop | `extrude:face_3` (1.03, 0, 47.36) | A neighbouring face is a revolved face, whose boundary this offset cannot extend | Same |
| Mitre bishop | `revolve:face_13` (-0.69, 0, 53.66) | The selected face is a conical face | Same |
| Mitre bishop | `revolve:face_13` (6.65, -0.82, 51.09) | The selected face is a conical face | Same |
| Revolve half | `revolve:face_4` (15, 0, 0) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Revolve half | `revolve:face_5` (-15, 0, 0) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| D-shaped boss | `extrude:face_0` (0, 0, 5) | A neighbouring face is a cylindrical wall whose axis is oblique or perpendicular to the move, so the sweep would leave an undercut | Same |
| Blind hole plate | `extrude:face_1` (0, 0, 0) | A hole in the selected face has a slanted wall, so the hole would change shape | Same |
| Top-edge fillet plate | `extrude:face_0` (0, -20, 5) | The neighbouring round is tangent to this face | Same |
| Top-edge fillet plate | `fillet:round_0` (0, -19.27, 11.27) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Top-edge fillet plate | `extrude:face_2` (0, 20, 5) | The neighbouring round is tangent to this face | Same |
| Top-edge fillet plate | `fillet:round_1` (0, 19.27, 11.27) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Top-edge fillet plate | `extrude:face_5` (0, 0, 12) | The neighbouring round is tangent to this face | Same |
| Rounded plate | `extrude:face_0` (0, -20, 6) | The neighbouring round is tangent to this face | Same |
| Rounded plate | `fillet:round_0` (-28.55, -18.55, 6) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Rounded plate | `fillet:round_1` (28.55, -18.55, 6) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Rounded plate | `extrude:face_3` (-30, 0, 6) | The neighbouring round is tangent to this face | Same |
| Rounded plate | `extrude:face_1` (30, 0, 6) | The neighbouring round is tangent to this face | Same |
| Rounded plate | `fillet:round_3` (-28.55, 18.55, 6) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Rounded plate | `fillet:round_2` (28.55, 18.55, 6) | The selected partial cylindrical face is not bounded by two straight radial caps | Same |
| Rounded plate | `extrude:face_2` (0, 20, 6) | The neighbouring round is tangent to this face | Same |

</details>

## Disqo enclosure clearance trials

Open **Geometry studies → Enclosure clearance gauges**. Four retained inserts cut their nominal pockets before Offset Faces relieves the selected walls. The clipped gasket is offset before it cuts the plate. The inserts start hidden. Measurements use the B-rep faces and retained inserts after a STEP round trip. These are trial allowances in millimetres.

| Fit | Offset Faces input | Measured wall-to-insert gap |
| --- | --- | --- |
| PCB pocket | Four adjacent flat walls, 0.25 inward | 0.25 on each wall |
| Glass seat | Cylindrical seat, 0.20 inward | 0.20 radial |
| Gasket recess | Outer cylindrical wall, 0.15 inward | 0.15 radial outside, 0 at the inner locating wall |
| Battery pocket | Pocket floor and one end wall, 0.50 inward | 0.50 beneath the insert and at the relieved end |

The clipped gasket trial moves eight planar walls inward by 0.15 mm, including four diagonal walls. After a 2 mm outline-width edit and reopening, the exported pocket walls are each 0.15 mm inside the corresponding nominal outline plane. The kept gasket tool and its pocket share the edited perimeter.
