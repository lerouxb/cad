# Workspace design

The mockup HTML/CSS is illustrative. The **index and notes prose** are the design rules.
The app should feel like an annotated drawing on paper, not a dashboard.

1. **Typography carries the interface.** Feature names, dimensions and states are set as
   type. Thin rules instead of cards; boxes only when a decision needs a boundary. Carbon print sets the day and night paper, ink and line weights. Instrument Lettering uses bold condensed names and titles,
   sans controls and labels, and monospaced measurements.
2. **One highlighter, used for state.** Yellow, pink, blue or green; one at a time. It
   means current, selected or changed. It is never decoration.
3. **Day and night are the same system, inverted.** Every surface must work in both.
4. **The timeline is the only permanent structure.** No sidebar, ribbon or mode switcher.
   Selecting a step displays its history prefix. A separate three-dot button opens step management. Every step has
   an editable name.
5. **Controls appear where the decision is.** Tool and options rows follow the current stage; a dimension
   editor at the dimension; support choices only when starting a sketch; export is a page
   because it is the end of the job.
6. **One contextual surface: the draggable stage popover.** Forms and transient
   decisions (extrude parameters, support choice, pattern/mirror/offset, file browser,
   body appearance, error recovery) live in a floating paper note over the stage. It is
   draggable by its header, stays where it was moved, and is clamped inside the stage.
   Body and Extrude/Revolve editors use a Direct leader to their timeline owner. Sketch editors follow the first selected element. See the [interaction contract](showcase/INTERACTION.md).
   Every popover ends with one footer: a one-line summary of what will happen, then a
   quiet `cancel`, then the primary `apply` (or the verb of the operation); a destructive
   action is quiet and separated. Editing reopens the identical popover pre-filled, and
   `cancel` restores the values from when it opened. It never becomes a permanent
   sidebar. The stage foot pairs health with view controls. The ruled line below
   history carries status and history feedback. Suppress/Unsuppress and Delete…
   belong to the anchored step menu. The [workspace study](mockups/01-history.html)
   shows the accepted arrangement.
7. **The background is a tool.** The sketch grid is the snap grid. Its step adapts to the
   zoom (and can be entered free-form), the scale bar shows one cell, and snap can be
   switched off while the grid stays as a reference. No wallpaper texture.
8. **One home for every fact.** Document identity, undo/redo and appearance in the
   header; creation actions on the selected sketch or support; history/names/summary in
   the timeline, feature parameters in the popover; solver/body health in one stage
   status line; tools, selection and view in the stage corners. Nothing repeats.
9. **Separate the study from the app.** The mockup bar is not app chrome. Appearance is a
   quick-access app setting in the header; a future settings surface can hold the rest.
10. **Typography is a contract.** Three families, eight app roles, one separate editorial
    layer for design pages. No raw type values outside the token block; run the audit
    before calling a UI change done.

**No red errors.** Failure is ink, a dotted rule and a single “!”; the highlighter is
reserved for the active choice. A failed step stays in history and the last good body
stays on the page.

When studying an operation, revisit the linked competitor examples for the picks, defaults, preview and recovery they show. Record a particularly instructive screenshot, tutorial step or test alongside the design question it answers, then try the gesture in our own sketch, stage and timeline. The clamp tutorial’s history pick for a mirrored cut is one such example. [FluidCAD study references](FLUIDCAD_AUDIT.md#what-the-public-source-and-tutorials-add) · [SolidCraft study references](SOLIDCRAFT_AUDIT.md#what-the-public-source-and-demonstrations-add) · [PhysCAD study references](PHYSCAD_AUDIT.md#what-the-public-manual-and-plugin-example-add)
