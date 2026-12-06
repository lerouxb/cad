# Milestones

Build a graphical, history-based modeler for enclosures, printable parts, woodworking and room layouts. A milestone lands when an editable example survives an upstream change, Undo and reopening with the expected geometry. Prefer trials with the installed solver and kernel before scheduling dependency work.

[Next steps](NEXT_STEPS.md) gives the execution order. [Milestone trials](MILESTONE_TRIALS.md) holds detailed acceptance cases by milestone. [Shipped history](MILESTONE_HISTORY.md) holds implementation records. Interaction decisions live in the [workspace design contract](WORKSPACE_DESIGN.md) and [design audit](DESIGN_AUDIT.md).

For the enclosure specifically, start with the [Disqo build trials](DISQO_ENCLOSURE.md) and [Fusion audit](FUSION_AUDIT.md). Other sources for future features and design studies are the [FluidCAD](FLUIDCAD_AUDIT.md), [SolidCraft](SOLIDCRAFT_AUDIT.md) and [PhysCAD](PHYSCAD_AUDIT.md) audits.

## Completed milestones

| Milestone | Outcome |
| --- | --- |
| M0 and technical spikes | Browser sketch solver, worker-based solid kernel and interactive viewport |
| M1 | Editable constrained sketches, dimensions and direct manipulation |
| M2 and M2.5–2.9 | Exact profiles and solids, sketch regions, trim, points, selection tools and the paper-and-ink workspace |
| M3 | Ordered, editable feature history, deterministic rebuilds and document persistence |
| M5.x | Shared boolean operations, preview and recovery behaviour |
| M6.0 | Sketch mirror, rectangular and circular patterns and closed-loop offset |

## M3 follow-up — Browser layout and rebuild inspection

**In progress.** Browser layout and per-step timings have shipped. The remaining milestone is recovering an earlier autosave as a copy, with predictable storage cost for a populated PCB and safe recovery when two tabs are open.

## M4 — Sketch supports and extrusion limits

**In progress.** Give Extrude independent start and end face or datum picks with signed offsets, starting with planes parallel to the sketch. Exercise a distance on one side and a face limit on the other with the Disqo button shaft. [Native extrusion settings](FUSION_AUDIT.md#extrude-dialog-settings)

Resolve general to-object and first/last intersections against the target body at the relevant history step. Use the mirrored button side holes and repeated pogo-pin press-fit holes as trials for cuts that stop at an entity. Start with the supported parallel-face limit and keep a missing intersection repairable. Settle whether an unconfirmed sketch support needs a temporary timeline row. [Support trials](MILESTONE_TRIALS.md#sketches-on-faces)

## M5 — Refinement features

**In progress.** Close gaps in direct editing, visual inspection and output.

- Sketch refinements include tangent and bisector construction, trace images, constraint-mark collisions and dimension leaders.
- Extend signed face offsets to tangent chains and trimmed or mixed surfaces. A blend rebuild needs a feature-graph decision. Compare rolling-ball and setback fillet corners on the Disqo clip. Add drafted extrudes and improve offset limits. [Refinement trials](MILESTONE_TRIALS.md#model-refinement) · [Offset audit](OFFSET_FACE_AUDIT.md)
- Measure rows and bolt circles, inspect coaxial holes across bodies, and derive mass from volume and density. Support inch entry at the UI boundary.
- Combine multiple cutting planes in a saved section. Trial print-overhang inspection and configurable PNG export. [Refinement trials](MILESTONE_TRIALS.md#model-refinement)

## M6 — More shape

**In progress.** Independent bodies, imported geometry and linked construction references are the foundation for the following work.

| Area | Remaining outcome |
| --- | --- |
| Feature patterns and construction | Extend the verified blind-cut and linear pin-row patterns to circular omissions, face-limited cuts and mirroring dependent details such as the PCB clip’s joins, chamfer and offset. Add path patterns and tangent or curve-normal planes. |
| Solid modeling | Thin-wall extrudes, ribs, lofts and sweeps, including helical paths. Establish path references before sweeps. Extend split tools and raised or recessed lettering. |
| Enclosures | Implement the approved lip-and-groove workflow, then study paired snap features. Build editable screw bosses and board supports. |
| STEP and appearance | Replace an imported revision and repair lost references. Benchmark persistent B-rep caching. Study face painting, directional finishes and colour exchange together before implementation. |
| Timeline | Finish multi-output selection and recovery. Trial build playback with the original editing state restored on exit. |
| Components and motion | Study the editing context. Use the linked Wristle PCB as a placement trial. Rotate and translate the populated board as one unit while preserving its internal placements. Then ground a case, fasten a PCB and operate a limited hinge or slider. Move occurrences without rebuilding part geometry while dragging. |
| Gears | Start with editable external spur gears. Add internal, helical and bevel forms, followed by meshing gear trains. |

[Shape and body trials](MILESTONE_TRIALS.md#m6--more-shape)

## M7 — Parameters

**Planned.** Dimension and feature fields accept inline arithmetic with units and named parameters shared across features. Study a one-click Parameters panel that can stay open while modeling, so changing a value and seeing its effect are part of the same interaction. Track references through renaming, diagnose cycles and expose where each value is used. Prove compact and wide enclosure configurations on one history before parameter overrides on assembly occurrences. [Parameter trials](MILESTONE_TRIALS.md#m7--parameters)

## M8 — Assemblies, drawings and exchange

**Deferred.** Build on the M6 occurrence and joint model for nested assemblies, rigid groups, captured positions, connectors, motion links, collision and exploded views. Test internal rigid groups on the Wristle PCB and pose capture on the enclosure assembly. Carry identity and appearance through assembly STEP, standard hardware and bills of materials.

Develop vector and mesh interchange, print layouts, revision comparison, sheet metal and drawing generation as their geometry becomes available. Workshop outcomes include a full-scale drilling sheet and a cabinet cut list with stock layout. [Assembly, drawing and exchange trials](MILESTONE_TRIALS.md#m8--assemblies-and-other-later-work)

## M8.5 — Scripted features and AI access

**Deferred until the core GUI is complete.** Establish versioned commands and queries before a source editor, deterministic scripted features and an opt-in agent bridge. Use the same model and undo semantics for GUI edits, generated suggestions and headless exports. Compare TypeScript and JavaScript tooling in a study. [ADR 0005](decisions/0005-scripted-features-and-ai-access.md) · [Implementation trials](MILESTONE_TRIALS.md#m85--scripted-features-and-ai-access)

## M9 — Limitations and deferred work

**Deferred.** Investigate richer sketch curves, lettering, surface analysis and editable CAD interchange against real files. Stage binding-dependent work after a small feasibility trial. Consider a native iPad editor once the browser version is proven in regular use. [Deferred ideas and exclusions](MILESTONE_TRIALS.md#m9--limitations-and-deferred-work) · [Current limitations](LIMITATIONS.md)

## M10 — CAM

**Deferred until there is a CNC use case.** Start with stock, work coordinates and a manual setup. Trial assisted setup, a 2.5D pocket, toolpath simulation and fixture checks before posting to a specific controller. [CAM trials](MILESTONE_TRIALS.md#m10--cam)
