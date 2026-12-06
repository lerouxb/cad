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

## Coverage review, 6 December 2026

| Disqo workflow | Evidence in this app | Still to verify on the original |
| --- | --- | --- |
| Build and reopen an editable case and lid | Pocket enclosure widens from 62 to 64 mm. Its screws, vent cuts, split and board recesses rebuild and export. [Example journey](../e2e/examples.spec.ts) | The exact sketch constraints, extrude starts and ends, and blend edge chains used in Disqo. |
| Allow for glass, PCB, gasket and battery | Four clearance gauges exercise those fit families. The offset audit records signed distances and identifies unsupported surfaces. [Offset audit](OFFSET_FACE_AUDIT.md) | The selected face sets, order and signed distances for the eleven original offsets. |
| Reuse geometry | Sketches, bodies and through-all extrude cuts support several mirror and pattern workflows. The flange and enclosure cover circular holes and paired vent rows. [Workshop examples](../src/core/doc/workshopExamples.ts) | Whether each of the four mirrors and three patterns took bodies, faces or features, and what later steps referenced. |
| Position bought-in parts and check fit | The Wristle trial brings in 152 placed solids, identifies two interferences and verifies the relief cuts. [Enclosure trials](DISQO_ENCLOSURE.md) | The six component inserts, occurrence identities, rigid group and two captured poses in the original assembly. |

A targeted second Fusion pass is worthwhile before claiming the enclosure can be reproduced. Open a copy of the original design, record each uncertain feature's timeline position, inputs and parameters, then replay representative cuts and clearance edits here. Compare fit and downstream references after changing one enclosure dimension. The December review checked the app and verified through the local Fusion MCP server that the original file is available in the Disqo project. The counts above still come from the November inspection.

The wider Solid workspace comparison covers tools absent from this particular part. Its Keep, Defer and Drop labels record the original design decisions. New milestones and priorities live in the roadmap. [Broader Fusion comparison](showcase/BACKLOG.md) · [Milestones](PLAN.md)
