# Tool showcase

The [interactive history workspace](../mockups/01-history.html) is the design reference for the document header,
stage tools, status lines and timeline. The step menu owns Suppress/Unsuppress
and Delete…. The app uses the drawing strip, anchored insert and step menus, and drag-to-reorder. The next design tasks are in [NEXT_STEPS.md](../NEXT_STEPS.md).

Interactive design targets for tools and input surfaces, including ones not built yet, split into eighteen pages.

This folder and [`../mockups/`](../mockups/) are the two halves of one design
system:

- the **[studies](../mockups/index.html)** fix the surfaces — timeline, sketch,
  model, support, export, errors, files, body;
- the **showcase** (here) makes the interactions work — pattern, mirror, offset,
  move/copy, combine, split, transforms, extrude, revolve, feature drafts,
  inspect, and the selection inputs (sketch and model).

The [study index](../mockups/index.html) lists both, and the shared interaction
rules are in [`INTERACTION.md`](INTERACTION.md). The timeline surface — steps,
bodies, groups and insertion — has its own contract in
[`TIMELINE.md`](TIMELINE.md). What Enter, Escape, a background click and a
timeline click do in every mode is in [`MODES.md`](MODES.md); how every sketch
constraint and dimension is drawn is in [`CONSTRAINTS.md`](CONSTRAINTS.md); what
a selection means and where its actions live is in
[`SELECTION.md`](SELECTION.md); the offset-face study is in
[`OFFSET_FACES.md`](OFFSET_FACES.md), the revolve study in
[`REVOLVE.md`](REVOLVE.md), the draft-on-the-model study in
[`DRAFT_VIEW.md`](DRAFT_VIEW.md), the operation/preview language in
[`BOOLEANS.md`](BOOLEANS.md), and the form input pickers in
[`PICKS.md`](PICKS.md).

| Study | Page | What it covers | Milestone |
| --- | --- | --- | --- |
| **Sketch layout** | [`index.html`](index.html) | rectangular / circular pattern, mirror, offset, **move/copy** | **M6.0** (ADR-0004) |
| **Sketch selection** | [`sketch-edit.html`](sketch-edit.html) | selection popover (constraints), inline dimension editor | app consistency (see INTERACTION.md) |
| **Dimension kind** | [`dimension.html`](dimension.html) | driving vs reference: the value as a field or a readout, a segmented kind control | M5 sketch polish |
| **Constraints & measurements** | [`constraints.html`](constraints.html) | every constraint mark, hover/select/delete, symmetric on vertical/horizontal axes, collisions, dimensions and the inline editor | app consistency (see CONSTRAINTS.md) |
| **Selection rules** | [`selection.html`](selection.html) | selection families, mixed sets, box/lasso + Backspace, feature actions, and form input pickers | app consistency (see SELECTION.md and PICKS.md) |
| **Sketch create** | [`sketch-create.html`](sketch-create.html) | rectangle / circle / arc variants, polygon | M6.0-era sketch polish |
| **Selection filters** | [`select.html`](select.html) | a contextual **tool options row**: selection filters, create variants, select other | M5 selection UX |
| **Model selection** | [`select-model.html`](select-model.html) | the same row on the model: **edges** / **faces** / **bodies** filters, one at a time | M5 selection UX |
| **Body ops** | [`body-ops.html`](body-ops.html) | **combine** (join/cut/intersect, keep tools), **split body** | M6 |
| **Booleans** | [`booleans.html`](booleans.html) | the four operations (`new body` / `join` / `cut` / `intersect`), the shared preview grammar, cut vs intersect, offset out/in, errors | see BOOLEANS.md |
| **Offset faces** | [`offset-faces.html`](offset-faces.html) | model face operation: move selected faces, distance/direction, hole/boss readout, chain, failure, history step | M5 v1 (see OFFSET_FACES.md) |
| **Bodies** | [`bodies.html`](bodies.html) | several bodies in one timeline, inline with the step that made them | M3/M6 (document model) |
| **Body transforms** | [`transform.html`](transform.html) | **move / copy**, **align** | M6 |
| **Extrude options** | [`extrude.html`](extrude.html) | start offset, to-object / to-next / all, taper, operation | **M3/M4** |
| **Revolve** | [`revolve.html`](revolve.html) | profile + in-plane axis, 1–360°, cylinder/tube/cone/sphere/torus, partial end faces, history step | M5 v1 (see REVOLVE.md) |
| **Feature drafts** | [`draft-view.html`](draft-view.html) | the draft opens on the **model**, 3D preview, profiles and axis picked in the same view, `look at sketch` as a camera preset | study (see DRAFT_VIEW.md) |
| **Model navigation** | [Orientation widget and view guides](orientation.html) | Free and upright orbit, six cube faces, plane jumps, origin, grid and checkerboard on one asymmetric part | model workspace study |
| **Inspect** | [`inspect.html`](inspect.html) | **section analysis** | M5 |

The decisions behind these (what to keep, drop, defer) are in
[`BACKLOG.md`](BACKLOG.md).

Open the pages directly in a browser. No build step, no server, no dependencies.
They share the paper/ink system in [`../mockups/`](../mockups/) (`mockup.css`,
`mockups.js`, `theme-init.js`); the two folders cross-link and evolve together,
and neither is imported by `src/`.

## What the sketch-layout study explores

The tools share one interaction problem: **the tool needs a configuration before
it can create anything, and the sketch is the only place that configuration can
be judged.** So each tool opens a small popup that lives next to the geometry it
will change, and every control edits a live preview on the canvas.

The preview grammar is the point of the study:

- **The selection stays the original.** Selected geometry is ink, with the
  highlighter wash behind it — the most prominent thing on the page.
- **What the tool will add is a preview, not a result.** New geometry is drawn
  dashed and lighter (`--ink-3` at ~70%), so it reads as a proposal you can still
  change. It is never highlighter-coloured: the highlighter means "current or
  selected", and a preview is neither yet.
- **The parameters live on the geometry.** Direction arrows, instance ticks, a
  sweep arc, a mirror line, a move arrow and an offset arrow are drawn on the
  canvas and are draggable, so the common edit does not need the popup at all.
- **The popup is context-sensitive.** It only exists while a tool is active,
  only shows the rows that apply (direction 2 appears when it is switched on),
  and disappears in `select` mode.

The same grammar carries into the body operations: a target body, a tool body,
an operation, and a live result — solids instead of curves.

## Objects, not one-shot edits

A pattern, mirror or offset is **not** a one-shot transform. `apply` keeps it as
a persistent **object** in the sketch — a named operation with its own
parameters, the way a constraint persists. That object is what makes the
operation re-editable later.

- **A badge marks the object.** A small glyph and name sit on the geometry it
  governs. Click it (or any of the geometry) to select the whole object; the
  highlighter washes the source and every piece it generated.
- **The selection line is the edit handle.** Selecting an object shows its name,
  parameters and **edit** / **delete** in the same selection line the app already
  uses for dimensions and constraints.
- **Edit reopens the tool.** Editing loads the object's own parameters back into
  the popup, previews the change with the same grammar, and updates the object on
  apply. Delete removes everything it made.
- **The timeline is the permanent home.** While the sketch step is active, its
  object count opens a list of the sketch’s objects by name, so they are discoverable even
  with nothing selected.

The recommendation this study makes: keep these as **sketch objects** (siblings
of constraints), not as separate history steps. The sketch step owns them and
the sketch’s anchored list names them. If M6.0 decides they are history steps instead,
the same badge + selection-line + edit flow still applies — only the home
changes.

## What the draft-view study explores

Extrude and revolve are solid operations whose first input is a sketch. The
app opens their drafts on the **model**, where both the source profile and the
solid are visible:

- the source sketch is drawn on its plane as a read-only overlay;
- the preview body is the subject, and the camera tilts to an oblique view of
  the plane rather than jumping to a world isometric;
- **profiles** are picked in a model pick mode: the preview ghosts, region fills
  become targets, and the form's list stays the truth;
- **the axis** is picked in the same 3D view: candidate sketch lines and X/Y are
  highlighted, the chosen axis is an infinite dash-dot line, and a crossing axis
  is a visible error;
- **`look at sketch`** is a view preset in the stage foot, not a stage switch.

The rule behind it is **one scene, two cameras**: the sketch stage is a camera
normal to the plane, not a separate world. The draft is the first place the two
must agree, and the long-run direction is an orbitable sketch view where the
geometry stays on its plane. The contract is
[`DRAFT_VIEW.md`](DRAFT_VIEW.md).

## How to use it

- The **tool line** at the top of the sketch switches tools. Each tool brings
  its own scene and a sensible starting selection.
- **Click geometry** to add or remove it from the selection; the preview and the
  summary update immediately.
- **Drag the on-canvas handles** (the dot on a direction arrow, the sweep handle,
  the offset arrow) to change spacing, angle or distance.
- **The popup** holds counts, axes, modes and corner style. **apply** commits the
  preview into a persistent object; **cancel** discards it.
- **Click an object's badge or its geometry** to select it, then use **edit** or
  **delete** in the selection line.
- Day/night and the four highlighters work as in the other studies, and persist
  in `localStorage` under the same keys.

## Design decisions

1. **Preview, not placement.** Pattern/mirror/offset are parametric and
   re-editable, so the mockup never draws a half-finished shape. It draws the
   whole proposal and lets you change the numbers.
2. **Selection first, then tool.** Selecting geometry and then invoking the tool
   is the Fusion order, and it makes "what will this operate on?" explicit. The
   tool can still be invoked with nothing selected, and then it prompts.
3. **Two preview weights.** The original selection and the proposed copies must
   never be confused. Ink + wash vs dashed + faint is the smallest encoding that
   survives both themes and all four highlighters.
4. **The parameters are on the geometry.** A popup alone would hide the effect of
   a change; a manipulator alone would hide the option. The study uses both.
5. **No new type or colour.** The popup uses the existing eight roles and the
   existing highlighter. A preview introduces no fifth state colour.
6. **The object owns the operation, not the copies.** Applying stores the
   parameters and the source selection; the instances are re-derived from them on
   every render. Re-editing changes the parameters, not the geometry, so the
   operation stays the single source of truth.
7. **Two homes, one fact each.** The badge is the canvas handle, the selection
   line is the edit handle, and the sketch output owns the permanent list. Each
   fact (name, parameters, actions) has exactly one home.

## Decided

- These are **sketch objects**, owned by the sketch step — the timeline lists them
  in that step's detail, not as steps of their own. A body-level
  pattern/mirror/offset would be a **history step**; that is a separate, later
  thing. (M6.0 / ADR-0004.)
- A **stale reference** in a sketch object is surfaced, not silently re-run.
  Provisional — revisit once there is a real case to look at.
- When a pattern/mirror lands as a **feature** (M6) rather than a sketch edit,
  the same popup grammar should still apply to solids and faces.

- **Move / Copy** translates selected sketch curves by signed X and Y distances. Move leaves the constrained
  source in the sketch as a dashed editing guide and moves its profile. Copy keeps both profiles.
  The arrow mark or translated curve reopens the operation. Other layout records continue to reference
  their own solved source geometry.
- **Linear body pattern** opens from a body chip or insert gap. The source remains in place. Count includes
  the original, and signed pitch spaces the copies along the selected world axis. Removing a copy by lowering
  the count makes its downstream references visibly unresolved. Restoring the count restores the same IDs.
- **Extrude start offset** shifts a blind extrusion along the support normal. Symmetric distance is centred
  on the shifted plane. Through all cuts across the target’s entire depth and hides the start control.
- **Sketch offset** starts from a circle or a closed outline of sketch lines and arcs.
  One edge selects an unambiguous loop. For a shared edge, select the curves of the
  desired outline together. Choose inward or outward, a distance in mm and miter or
  round corners. The dashed preview shows the result. A collapsed or self-intersecting
  contour shows a diagnostic and disables Apply. Reopen from the offset mark or a
  generated edge.

## Open questions

- Circular pattern axis: is it always a sketch point (axis normal to the plane),
  or can it be a projected edge / axis? The study only offers a point today.
- Should the popup be draggable and remember its position, like Fusion's?
- What is the keyboard story? Fusion uses `R`/`P`/`M`/`O`; the app already gives
  `P` to the point tool, so the shortcuts in the tool line are placeholders.

## Files

```
index.html           sketch layout: pattern / mirror / offset / move-copy
sketch-edit.html     sketch selection: constraint popover + inline dimension editor
dimension.html       dimension kind: driving / reference at the dimension
sketch-create.html   sketch create variants: rectangle / circle / arc / polygon
select.html          selection filters as a tool options row
select-model.html    model selection: edge / face / body filters
body-ops.html        combine + split body
booleans.html        the four operations + the shared add/remove/ghost preview
bodies.html          multiple bodies inline in one timeline
transform.html       move / copy + align
extrude.html         extrude options (start, end, taper, operation)
revolve.html         revolve profile, axis, angle and history step
draft-view.html      the draft opens on the model: live 3D preview + 3D input picks
inspect.html         section analysis
showcase.css         popup, preview, manipulator and 3D styles (mockup tokens)
showcase-ui.js       shared draggable popovers + the footer action grammar
showcase.js          sketch model, preview geometry and interaction
showcase-create.js   the create-tool atlas
showcase-edit.js     the selection popover + inline editor
showcase-dimension.js  the dimension kind control (driving / reference)
showcase-select.js   the tool options row (filters, create variants, select other)
showcase-select-model.js  the model-mode selection scene
showcase-3d.js       isometric helpers + body ops + transforms + extrude + section
draft-view.js        the draft-view live stage: 3D scene, profile/axis picks, camera
showcase-constraints.js  the constraint/measurement atlas, finder and collision examples
INTERACTION.md       the interaction contract (popover, actions, foot)
MODES.md             the input contract (modes × Enter / Escape / background / timeline)
CONSTRAINTS.md       the constraint and measurement contract (marks, dimensions, states)
SELECTION.md         the selection contract (families, actions, marquee, delete)
PICKS.md             the form input contract (row + list, model/sketch/single pick patterns)
OFFSET_FACES.md      the offset-face contract (history step, distance, failure, kernel)
BOOLEANS.md          the boolean contract (new body, join, cut, intersect, preview, errors)
REVOLVE.md           the revolve contract (profile, axis, angle, history, kernel)
DRAFT_VIEW.md        the draft-on-the-model contract (stage, camera, picks, exit)
TIMELINE.md          the timeline contract (steps, bodies, groups, insert)
BACKLOG.md           the gap decisions (keep / drop / defer) and their homes
README.md            this file
```

The typography contract in [`../mockups/TYPOGRAPHY.md`](../mockups/TYPOGRAPHY.md)
still applies; this folder follows it but is not yet part of
`check-typography.mjs`.


## Model navigation

Open the [orientation study](orientation.html) and drag near the centre of the rocker arm to turn it. In **Free**, drag around the outside of the viewport to roll it. In **Upright**, the same drag keeps the world Z axis vertical. Click a cube face or XY/XZ/YZ for a square-on view. Home returns to isometric and preserves zoom. Keyboard users can focus the stage, orbit with the arrows, roll with Q/E in Free, and press Home.

The app and study open with **Upright**, **Perspective**, the cube visible and all guides off. Upright carries the heading through top and bottom during a drag. Clicking a cube face or plane label gives an exact view. **View options** groups the settings under Orbit, Projection, Display and Guides. Switching projection keeps the scale at the orbit target. The home icon returns to the isometric direction in either projection.

Under **Guides**, try the origin by itself, then add the world planes. Compare a line grid with a checkerboard on the same plane. A plane jump moves the surface guide to that plane. Hiding the widget keeps guides in place and leaves a small **View** control in the top-right to restore it. The app remembers these choices across documents.

[Model navigation decision](../decisions/0008-model-navigation.md) · [Fusion navigation preferences](https://help.autodesk.com/cloudhelp/ENU/Fusion-GetStarted/files/GS-PREFS-SETTINGS.htm)

## File dropdown study

[Document menu and File shelf](../../work/file-dropdown.html) compare two ways to organize the filename dropdown.
Document menu puts rename, copy, download and export first with recent documents below.
File shelf opens the local list first and gives the active document its own tab.
The study uses sample documents and simulates disk transfers. The production layout decision is open.

In an isolated Chrome session, New, Open from disk, editable .cad download, local reopen,
copy, rename, confirmed deletion and STL/STEP exports completed. An invalid .cad file
displayed an error, and an empty document disabled solid export. The audit exposed two
timing issues: switching documents before autosave could lose a rename, and dismissing
the menu while renaming could show a stale input on reopening. Both fixes were checked
through the same Chrome flow.

Opening an older .cad download with the same document ID also replaced the newer local version.
Both proposals offer **Open as a separate copy** or **Replace local version** in this case.
Try **Open .cad from disk…** and choose the earlier version in the study.
