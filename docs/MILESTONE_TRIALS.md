# Milestone trials

Use the section for the milestone being worked on. Each entry describes an outstanding decision or a concrete acceptance case. The [roadmap](PLAN.md) owns milestone scope and status, and [next steps](NEXT_STEPS.md) owns execution order.

## M3 follow-up — Browser layout and rebuild inspection

- Recover an earlier autosave from the Document menu after reopening the browser. Restore the chosen revision as a copy. Measure retained storage with the populated Wristle PCB and verify that recovering in one tab preserves work in another.

## M4 — Sketch supports: datum planes and faces

### Datum planes

- Decide whether to show a pending “untitled” history row before applying the
      sketch support (mockup 04).

### Sketches on faces

- General to-object termination with a stored `TopoRef`, plus first/last face encountered along the extrusion. Resolve against the target body at this history prefix and report a missing intersection.

## M5 — Refinement features

### Sketch refinements (from gap backlog)

- Construct common tangents between two round curves, tangents through an external point and angle bisectors between lines. Preview the available solutions before picking a side. Drag the inputs to verify the chosen construction stays constrained.
- Add a reference image on the sketch plane for tracing, with placement, scale and visibility. Keep it outside profile extraction.
- **Constraint marks, Phase 2**: conflict ghost + `!` for the checked preview
      (2a); stacking slots/LOD clusters, the hover fan, the cursor chooser, pinned drag
      with `reset position`, label priority and coarse-pointer hit targets (2b).
- **Measurements, Phase 3**: open arrowheads on angle/radius leaders, the diameter
      through-line/leader choice, witness-line gaps, label collision defaults, and the
      0° angle behaviour.

- Support signed one-sided blind extrude distances in create, edit and replay. Trial the Disqo nut pocket (−1.6 mm) and the battery body (−4.3 mm). Keep thicknesses and radii positive where their geometry requires it. [Signed fields](FUSION_AUDIT.md#signed-fields-and-arithmetic)

### Model refinement

- Extrude taper angle — drafted side walls without a separate Draft feature
- **Offset tangent-chain selection** — expand the face pick and retain the
      current offset validation.
- **General curved face offsets.** Extend to trimmed curved patches, tangent
      chains, mixed surface selections and B-spline faces. Replay Disqo’s −0.2 mm glass clearance on its cylindrical wall and the −0.15 mm gasket clearance on eight planar faces. Record which neighbours fail to trim, if any. Trial the released history-returning binding and check that later features still resolve the moved faces. [occt-wasm 5.26.0](https://github.com/andymai/occt-wasm/releases/tag/v5.26.0) · [Historical inputs](FUSION_AUDIT.md#earlier-findings-resolved-by-rollback) · [Kernel limits](LIMITATIONS.md#u1--selected-face-offsets)
- **Fillet corner shape.** Compare the installed kernel’s result with Fusion’s rolling-ball and setback settings on the same three-edge corner at 0.25 mm, then replay the case clip. Compare sections through the corner and tangency along each adjoining face. The current binding accepts edges and radii but exposes no corner-mode selector. A three-edge corner on a 20 × 25 × 30 mm block built one valid solid at R0.25 with the installed kernel. Compare the corner with the Fusion reference before proposing a binding change. No matching open issue was found in the occt-wasm or brepjs tracker. [Disqo fillets](FUSION_AUDIT.md#fillets-and-chamfers)
- **Direct blend rebuild during offset** — revisit with a feature-graph ADR.
      The supported workflow is to insert the offset before the fillet in history.
- Offset's adaptive slider ceiling from the shortest **adjacent** dimension (the
      current ceiling is the body's shortest dimension).
- Extend circular-rim measurement to rows, reporting successive centre spacings. Trial the row and bolt-circle readouts on an imported part. The six-hole flange covers pitch-circle diameter and the angular gap left by a missing station.
- Inspect hole stacks across touching bodies. List each coaxial bore's diameter, total grip length and unpaired holes. Check four lid screws against their posts, including a counterbore and a deliberately displaced hole.
- Let users choose material density and calculate mass from exact body volume. Add millimetre/inch entry and display at the UI boundary while keeping model geometry in millimetres.
- Combine clipping planes in a saved section. Cut away a quarter of the case to expose a switch while preserving the other three quarters. Verify the section reopens and solid exports retain the whole body.
- Preview print overhangs for a chosen build direction and limiting angle using the display mesh. Exclude bed contact and check that flipping a recessed lid changes which faces are flagged.
- Offer explicit PNG dimensions and a transparent background alongside viewport-size export. Check framing and resulting pixel dimensions on a README image of the bishop.

## M6 — More shape

### Feature/body patterns and shape

- Evaluate other feature mirror sources such as blends and ribs.
- Mirror selected features onto a target body.
- Extend Skip instances from linear patterns and circular cut patterns to circular body patterns. Preserve surviving instance IDs across count edits, undo and reopening, and diagnose downstream references to a skipped body. Evaluate every-nth exclusions once single skips work.
- Extrude an open sketch chain as a thin wall. Try a constant-thickness partition in the Pocket enclosure and report corners where the offset intersects itself.
- Pattern bodies and supported features along a path. Define spacing and orientation along the curve and preserve instance identities when editing an arc of enclosure clips.
- Construct a plane normal to a curve at a chosen point using its local tangent. Use it as the support for a sweep profile.
- Define a datum plane tangent to a cylindrical face at a picked location. Use it for both a sketch and a cutaway, then change the shaft diameter and check that the plane follows the surface.
- Once profile/path references are stable, sweep a section along a cable route and loft between two or more closed sections. Use the smallest representative part to verify exact output and downstream face references.
- Add helical paths around an axis, then sweep a profile for a spring or modelled thread.
- Build a stiffening rib from an open sketch line up to the surrounding walls. Evaluate wrapping a closed profile onto a cylinder, then a cone, for raised or recessed lettering.
- Try body tools and a cutting surface swept from a sketch edge for Split Body. Offer retaining either side or both, and recovery when the tool changes.

### Enclosure features

- Review the [paired seam study](../work/enclosure-seam.html) on the Pocket enclosure. The [selection workflow study](../work/enclosure-seam-workflow.html) starts from a planar mating rim and requires an explicit pick on a second body. Try changing roles, sectioning the seam and reopening the single paired feature. Compare the section in the stage with an editable enlarged section in the form. After choosing the interaction, implement one shared clearance per flank and verify both bodies after a width change.
- Add a paired snap hook and catch. Build on the paired-body workflow and verify that the two features stay registered after changing the seam.
- Add screw bosses with a pilot hole, optional ribs and root fillets, and support pads for a board. Trial editable, material-specific defaults for wall thickness, draft and clearance on two enclosures.

### STEP import and appearances

- **Replace the source of a STEP import.** Pick revision B of the Wristle board, including one moved switch and one removed part. Preserve matched output IDs and dependent cuts, identify lost references, retain the previous geometry on a failed import and make replacement undoable.
- Trial a persistent imported B-rep cache if STEP reading and exact solid preparation remain a bottleneck. Compare against the display-cache baseline and keep the embedded STEP as the portable source.

### Face painting and surface appearance

- **Study the whole painting workflow first.** On a wooden cabinet with one painted face and a two-colour imported part, try painting one or several faces, previewing a finish, and clearing an override. Compare entering from a face selection and from the body appearance chip. Make it clear whether the colour comes from the source file, body or face.
- Implement the chosen workflow as one feature. Save face overrides on stable references, support undo and reopening, and check which faces keep their finish after a fillet, cut or move. Include directional finishes such as wood grain and brushed aluminium in the study, with scale and orientation.
- Check the exchange boundary with the same two-colour part. Verify STEP face/body colour round trips; assess material metadata, image data and surface coordinates on a real file before scheduling any reader/writer or texture dependency changes.

### Components and motion in the graphical editor

- **Compare contexts before choosing one.** Prototype the same task in the modelling workspace and in a separate assembly/motion context: ground an enclosure case, fasten its PCB, hinge its lid, then edit the lid and return to the same pose. Compare selection, timeline focus and the transition between editing a part and moving its instance. Repeat with two instances of one furniture part to see whether editing one definition and placing each copy feels clear.
- **Ground and fasten.** Use the chosen interaction for a first component slice. Give each occurrence its own stable ID and placement while sharing its part geometry. Ground the case in world space and fasten the PCB to it.
- **Drag and play one joint.** Give the lid hinge angular limits and a sliding button travel limits. Drag to either stop, then play, pause, scrub and loop a saved joint motion. Restore the design pose and selected history step on exit. Use occurrence transforms so dragging a lid does not regenerate the part on every frame.

### Parametric gears and gear trains

- **Create a gear.** Start with an external involute spur gear. Enter tooth count,
      module, pressure angle, face width and bore in one form. Preview the pitch circle
      and finished teeth, then apply. Reopening the timeline step lets the user change
      those values and rebuild downstream features.
- **More gear types.** Add internal spur gears, helical gears and bevel gears in
      slices. Each gets the inputs its geometry needs, such as helix angle and hand
      for a helical gear. Verify tooth geometry and meshing against a reference pair
      for each type.
- **Lay out a gear train** once gears can be separate bodies. Pick a driver, add a
      mating gear or idler, and preview pitch circles, shaft centres, rotation directions
      and the overall ratio. Changing a tooth count updates the layout. A three-gear
      example should show that an idler changes the output direction relative to a
      two-gear pair while preserving the ratio magnitude.

### Timeline: bodies and groups

- Play back the build one timeline step at a time. Try the Mitre bishop with step names as captions and optional sketch drawing. Restore the original history cursor, camera, selection and open editor on exit.
- Verify continuity when returning from an output's editor to a long list, including its row and scroll position. Carry selected and lost output references into future component namespaces. The [timeline contract](showcase/TIMELINE.md) owns chip layout and actions.

## M7 — Parameters

- Allow typed arithmetic directly in sketch and feature fields. Trial `-(1 mm + 4.3 mm)`, `buttonDiameter / 4` and a chained parameter reference. Keep the expression on edit and reopen, show its evaluated value, and report unknown names or incompatible units. [Fusion expressions](FUSION_AUDIT.md#signed-fields-and-arithmetic)
- **Design study before implementation.** Use sample enclosure values to compare a floating palette with a docked panel. Try a visibly labeled **Parameters** control within one click of both sketch and model view. Both layouts show the same editable names, values or expressions, and units. Try leaving it open while orbiting, selecting a face or editing a sketch. Compare placements on a small viewport before choosing its permanent home.
- In the Pocket enclosure, change `caseWidth` while watching both halves rebuild. Then tune `lidClearance` with the seam in section. Keep the table open, preserve the camera and focus, and make each committed value change one undo step. Rename a variable and verify that its expressions still resolve.
- Implement named parameters with units, expression evaluation in dependency order, and expression editing in dimension fields.
- Show which dimensions and features use a parameter and jump to each from the table. Promote an existing dimension to a named parameter and use it to drive the case and lid.
- Cycle detection with a clear error
- Use a named parameter across several features, starting with enclosure width and lid clearance. Add named configurations that override parameter values on the same history. Check that editing a shared feature fixes both the compact and wide case. M8 can then supply parameter overrides per inserted occurrence.

- Import and export a parameter table as CSV or JSON once expressions and units round-trip. Preview name, unit and expression errors before applying a revised enclosure-size table as one edit.

## M8 — Assemblies and other later work

Assemblies and joints, drawings, STEP assembly import, curved-face sketches, sheet metal,
collaboration, plugin API.

### Assemblies (largest structural gap)

Extend the [M6 component and motion workflow](#components-and-motion-in-the-graphical-editor) once it has been exercised on an enclosure and on repeated parts.

- Extend component insertion to nested assemblies and reusable STEP parts. Preserve the instance identity and placement conventions established in M6.
- Preserve each part’s body appearances when inserting it into an assembly.
      Repeated instances initially share the source part’s materials and textures.
- Once rotary joints exist, drive a gear-train assembly by turning one shaft.
      Use the gear relationships from M6 to turn its mating gears at the expected ratios.
- Rigid Group: fix a set of components together
- Capture Position / Snapshot: record and restore component positions
- Assembly `TopoRef` addressing across instances; stable references through snapshot
      and rigid-group edits
- Expose named faces, axes and connector frames on a reusable part. Let an occurrence override the part's parameters and let another part reference its exposed geometry. Diagnose circular dependencies.
- Export the occurrence tree and placements to assembly STEP once we have stable occurrence IDs. Check repeated instances, names and colours on reimport.

- Place sized standard hardware as reusable components. Store part number and revision on the definition. Export a flat or nested bill of materials to CSV with occurrence quantities and purchased assemblies. Check one lid, four screws and one populated PCB.
- After density and occurrence placement are available, report inertia and principal axes for a component or assembly. Verify a repeated part at two known offsets against a hand calculation.

### Linked assembly motion

- **Solve linked mechanisms.** Add cylindrical, planar and tangent mates, gear ratios and copies that retarget their mates. Use two coupled gears and a cam follower to evaluate solver support for dragging, playback and conflicting constraints. Reuse fit inspection to locate interference at a chosen pose.
- Stop a moving joint at first contact. Swing the Disqo lid past a tall board component and locate the first touching pair, including a collision between two otherwise clear sampled poses.
- Model a belt and two timing pulleys, then drive their joints from pulley tooth counts. Check belt position, rotation direction and speed ratio after changing the driven pulley.
- Create an exploded assembly presentation with camera and occurrence-position keyframes. Return to the assembled pose after playback and preserve the design placements on save.

### Other M8 work

- Import DXF and SVG outlines as editable sketch curves and export sketch lines, arcs and circles as native DXF entities. Round-trip a board outline at known dimensions, including its mounting-hole diameters.
- Clean up an imported sketch outline. Preview duplicate curves, slivers and nearly coincident endpoints at a user-set tolerance. Repair a board outline with a small gap and doubled arc in one undoable edit, and check the enclosed area and hole count.
- Support mesh exchange for printing and viewing. Trial 3MF and glTF mesh-body import plus coloured 3MF and GLB export. Check dimensions on a printable part and placements and appearance on the room example.
- Hand off selected bodies to a slicer. Reopen a downloaded 3MF and check that the case and lid retain separate objects, colours and millimetre scale. Evaluate direct slicer launch on platforms with a supported handoff.
- Preserve a multi-plate print layout across a design revision. Place a case and lid on separate plates, revise the lid and export just its plate. Check object identity, orientations and the untouched case placement against the full layout. The Orbit project publishes both a full layout and a revision containing only changed parts. [Orbit exchange trial](SOLIDCRAFT_AUDIT.md#end-user-video-and-a-public-assembly-benchmark)
- Compare an imported revision and an edited body at a chosen tolerance. Show where the surfaces deviate and report which differences have an exact volume. Try a revised lid with mostly coincident faces.
- Exercise sheet-metal rules with a flanged tray. Specify thickness and bend allowance, unfold it and check the flat dimensions and bend lines in DXF.

- Produce orthographic SVG and DXF views, including optional hidden and tangent edges. Check projection and physical scale on a dimensioned part before adding batch drawing export.
- **Automatic drawing generation.** Generate a first sheet from a selected part with aligned standard views, scale, a populated title block and hole callouts derived from the model. Let the user move views, choose dimensions and add notes. Try a shelf side with two rows of shelf-pin holes. Change the hole spacing, regenerate the sheet and check that callouts follow the holes, manual notes survive and the 1:1 PDF still works as a drilling template. [Drawing workflow reference](PHYSCAD_AUDIT.md)
- **Cabinet cut list and sheet layout.** Derive panel sizes, thicknesses and quantities from assembly occurrences. Lay panels on stock sheets with a kerf allowance and grain direction. Add a shelf, regenerate and check the count and layout while preserving the assembled model. A printable cut sheet is useful for a table saw before any CAM integration. [Viewer workflow in the PhysCAD audit](PHYSCAD_AUDIT.md#launch-video-and-viewer-comments)

- Extend the shipped sketch, datum and individual body eyes to constraints, construction,
      dimensions and opacity. Individual bodies already support temporary isolation. Design the remaining controls
      before bolting it onto the timeline/panel (deferred design pass).

## M8.5 — Scripted features and AI access

Goal: a deterministic escape hatch for geometry, plus a stable machine interface to the
whole app. A complicated sketch should be typable or AI-generated instead of clicked;
the same commands should generate demo parts and drive recordings without pixel-level
automation.

The design decision is in **ADR-0005**; this is the delivery checklist.

### M8.5.0 — Command/query layer (prerequisite)

Begin implementation after the core graphical editor is complete. An optional earlier design study may explore how to open a step's source and return to its dialog. Leave the file-format changes, command API, editor/compiler and agent integration for this milestone.

- Write downloaded `.cad` files as strict JSON with two-space indentation. Check that changing one dimension produces a readable diff and that compact and formatted documents reopen identically.
- Separately evaluate JSON5 input for comments and trailing commas, including what happens to comments on re-export. Keep strict JSON output interoperable.
- Start the command API with one existing sketch or extrude. Preview an edit addressed by stable step ID, apply it as one undoable change and return rebuild diagnostics.

- `core/commands`: serializable, versioned commands for every document mutation the
      UI performs (draw/constrain/dimension, extrude, edit, suppress, reorder, delete,
      undo transaction). The UI dispatches commands; headless/AI uses the same schema.
- Commands return `{ doc, solved, regions, diagnostics, events }`; queries expose the
      document, active feature, regions, rebuild status and ephemeral UI state.
- Deterministic ids and transaction/merge keys; one gesture = one undo entry. Units
      (mm) and angles (degrees) stay at the boundary, as in the UI.
- Generate a capability manifest + command reference from the schema so AI is
      grounded in supported operations and limits.
- Add semantic geometry queries over feature ownership, surface/curve type, plane and direction. Resolve a query such as “circular edges on this step's top face” against the current prefix and report ambiguous or lost matches.

### M8.5.1 — Code view and replace (first user-facing slice)

- A `code` action on a sketch/extrude opens a **full-stage source sheet** (like the
      sketch editor; not a permanent sidebar) with a summary + quiet `cancel` + primary
      `apply` footer, matching the interaction contract.
- Generate canonical builder code from the feature's JSON: points/curves/constraints/
      dimensions for a sketch; sketch/regions/height/direction/operation/end for an
      extrude. Stable ids/names so an unmodified apply is a no-op.
- Parse/evaluate without committing, show diagnostics inline, and apply as one undo
      entry. Preserve ids where possible; remap downstream region refs or fall back to
      auto with a visible diagnostic.
- Invalid code keeps the last good body and the editor open; it never commits.
- Optional: store the last applied source as metadata (not executed) so it can be
      reopened; mark it stale when the feature is edited by hand. Schema bump + migration.
- Round-trip tests: every fixture feature → code → same JSON and same solid.
- Map a timeline step to its source range and back. Edit an existing step, reopen its regular dialog, change a value there and regenerate the source. Extend the sketch/extrude trial to the bishop's revolve and the lid recess.
- Compare **TypeScript snippets** with JavaScript plus generated type declarations. Trial API completion, diagnostics and source mapping on the same edit. Measure browser download size, startup and compile cost before choosing the editor/compiler. This choice is independent of the JSON document format and JSON5 import.
- Offer an external editor and coding agent a versioned file workflow over the same builder API. Specify how to preview/apply a saved edit, preserve feature IDs, and handle simultaneous file and dialog edits. Add source breakpoints mapped to the history cursor once source ranges are stable.

### M8.5.2 — Scripted features

- A `script` feature type stores versioned source + inputs; source is the truth, output
      is derived and cached by hash. Derived geometry is read-only; editing the source is
      the only edit. No dual source of truth.
- Isolated deterministic runtime (worker or sandboxed iframe; no DOM, kernel, network,
      filesystem, clock or nondeterministic randomness; time/memory limits). Choose the
      sandbox with a separate dependency ADR; do not run user/AI code on the main thread.
- Failed scripts are per-feature diagnostics: skip the feature, keep the last good
      body, and say which script failed and why.
- Builder API covers sketches first (points, curves, constraints, dimensions), then
      extrude/booleans; later sketch layout operations and feature patterns.
- Deterministic ids from source hash + call order; a script edit invalidates its cache
      and downstream features rebuild in order.
- Let a reusable scripted feature declare its inputs, dialog and preview. Trial a PCB standoff and a vent grid. After the API and runtime are versioned, allow projects to pin and share packages of features, parts and assemblies, including gears.

### M8.5.3 — AI bridge and demo runner

- **Start a model from a description.** Offer a text input when starting a part.
      For example, “Make a chess bishop 60 mm tall with a diagonal notch.” Generate a
      preview with named, editable sketches and features using the M8.5.0 command layer.
      Show the dimensions assumed by the generator. The user can revise the prompt,
      accept the part and continue modelling directly on its timeline.
- Use the workshop examples as acceptance cases. Generate a recognisable bishop and
      a geometrically different part from their descriptions, change a driving dimension
      by hand and reopen the saved `.cad`. Both parts must rebuild without contacting the
      AI again. If the requested geometry exceeds the supported commands, identify the
      missing operation in the preview.
- Expose query/apply/run over an opt-in local-only bridge (MCP or loopback HTTP); in
      development also a `window.cad` handle. Clients never touch the kernel directly.
- A text console/command palette uses the same commands; selection and active feature
      can be inspected and set as explicit UI state, not guessed from the DOM.
- AI-generated code lands in the same source sheet for preview/review before `apply`;
      no silent commits. The manifest, current document and diagnostics are available to
      the client as structured data, not screenshots.
- Scenario files: command list + camera keyframes + waits. A headless runner builds a
      `.cad`, captures screenshots, and drives Playwright video for demo parts.
- Trial-build an edit to an existing model before writing it. Review a source diff and two images at the same camera pose with body count, bounds and volume changes. Accept or revert the edit as one transaction whether it came from the editor, an agent or MCP.
- Offer headless rebuild and export over the same commands, starting with STEP, STL and PNG. Add SVG/DXF after projected drawings, and batch outputs by named configuration after M7.
- Capability manifest + examples, so AI can discover features, limits and error
      recovery instead of hallucinating. Every command remains undoable and replayable.

**Non-goals for v1:** arbitrary network/filesystem access from scripts; a plugin
marketplace; exposing OCCT handles; pixel-coordinate automation.

## M9 — Limitations and deferred work

This section catalogs limitations. Promote an item to a delivery milestone when a
real part needs it, with numeric tests and an ADR for any change to a design decision.

### Sketch entities and tools

- Ellipses, parabolic/hyperbolic arcs, general conics and general B-splines/NURBS. The
  solver has no entity for these; approximate with lines/arcs until promoted.
- Use Disqo’s watch strap to test multi-span cubic control-point curves, construction fit-point guides and closed-profile extraction after editing a control point. Reproduce the −0.5 mm offset of the two fitted guides, drag a guide point, and check the rebuilt outline and local offset distance. The installed kernel can create a B-spline edge from poles and knots. A seven-point fitted guide produced a valid cubic edge. On this open guide, `offsetWire2D` returned a closed 12-edge wire for both signs of 0.5 mm. Check how to extract and retain the intended one-sided curve through an edit. OCCT has an open wire-offset failure on another input. SolveSpace separately tracks constraining a point on a Bézier curve. [OCCT #191](https://github.com/Open-Cascade-SAS/OCCT/issues/191) · [SolveSpace #313](https://github.com/solvespace/solvespace/issues/313) · [occt-wasm NURBS construction #172, closed](https://github.com/andymai/occt-wasm/issues/172) [Native sketch inventory](FUSION_AUDIT.md#watch-strap-sketch)
- Trial cubic Bézier first using the installed solver's `E_CUBIC` and an exact profile-to-kernel path. Follow with through-point splines and editable ellipses once their constraint and profile representations are supported. Verify round-to-round tangency with the installed solver and drag projection; defer unsupported combinations until the necessary binding is available.
- Free 3D sketch entities and 3D constraints; the document and solver are 2D-plane.
- Sketch text needs font outlines that form valid profiles with holes. Start with straight labels for cuts and extrudes, then fit text along a path. M5 can ship tracing images independently.
- Divide an edge into N segments after M5 split-at-point.

### Features, bodies and assemblies

- Explore free 3D paths, curved-face sketches and projection onto surfaces. A curved sweep beyond the planar M6 scope needs a path representation first.
- Investigate direct multi-face Press/Pull, thicken, and modelled threads. Hole creation, including clearance holes and recesses, already has an editable feature.
- Evaluate collaboration and a plugin API after the document and component interfaces are stable.

- Evaluate zebra stripes, curvature and draft-angle inspection on a blended or moulded part. Test what surface derivatives the installed kernel exposes before scheduling implementation.
- Evaluate editable FreeCAD interchange on a small supported feature history. Compare the rebuilt shape with the source and offer a named geometry fallback when a feature cannot be translated. Assess reader dependencies here.
- Trial Fusion migration on a copy of the Disqo design. Compare direct F3D/F3Z import with transfer through a Fusion add-in. Inventory sketches, constraints, features and occurrence placements that remain editable, and report any geometry-only fallback or lost references.
- After mesh import, trial recognition of planes and cylinders as editable B-rep faces. Compare dimensions and surface deviation on a known faceted part and report ambiguous regions on a scanned mesh.
- Once modelled threads and printable export exist, trial an export-only thread clearance on a mating pair. Verify the exported fit and that the editable design retains its nominal dimensions.

### Dropped

Sketch scale · sketch extend · arc-length/tangent-distance/
ordinate dimensions · primitive bodies · silhouette split · replace /
delete face · boundary fill · stitch/unstitch/simplify · direct modeling without history.

### Open design questions

- **Visibility toggles:** show/hide sketches, bodies, constraints, construction,
  dimensions; isolate/opacity as one coherent surface.
- **Assemblies:** component/occurrence model and `TopoRef` addressing across instances.
- **Projection grammar:** projection feature, sketch import or view transform.

### Native iPad app trial

After the graphical browser app is proven in regular use, trial a native iPadOS app. Take one editable part through sketching with Apple Pencil, orbiting with touch, timeline edits, save/reopen in Files and STL export. Use that trial to decide which document, history, solver and kernel code can be shared and which interactions benefit from native controls.

## M10 — CAM

Revisit when there is a CNC machine or a specific machining project to design for. The current priorities are printable parts, woodworking mockups, and room and furniture layouts.

- **Manufacturing setup.** Select the finished body or assembly occurrence, define stock, work origin, tool axis and units, then choose a cutter and clearances. Reference the design by stable IDs and mark affected operations stale after an upstream edit.
- **Assisted CAM setup.** Once a manual setup works, study which choices can be proposed from a selected face and stock dimensions, and which belong in a reusable machine or shop preset. Try two sizes of a cabinet hinge jig. Inspect the proposed stock, origin, orientation and clearance against the clamps, edit one value, then carry the accepted setup into toolpath simulation. [Multi-setup reference](PHYSCAD_AUDIT.md#where-there-is-already-a-plan)
- **First 2.5D milling operation.** Use a flat enclosure blank with one closed pocket. Generate depth passes and cutter-centre paths for a flat end mill. Verify pocket depth, wall allowance, cutter reach and clear retracts against the stock. Add contours and drilling once the pocket works.
- **Simulation before machine output.** Preview cutting and rapid moves, simulate remaining stock, and flag gouges or fixture collisions. Evaluate available offset/path libraries against the pocket fixture before choosing CAM dependencies.
- **Postprocessing.** Start with one documented three-axis controller dialect. Export G-code with explicit units and work coordinates, and compare the posted motions to the simulated toolpath. Additional machines and operations follow a verified first post.
- With a target machine, compare two setups for the same pocket and fixture. Carry the remaining stock into the second setup, check travel and spindle/feed limits, and compare estimated cycle times with a measured run.
