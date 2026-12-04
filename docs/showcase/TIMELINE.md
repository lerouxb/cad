# Timeline contract

`INTERACTION.md` covers the popover/actions/foot contract. This file covers the
**timeline**: how steps, bodies, groups and insertion behave, and why. It is the
contract for the [interactive history workspace](../mockups/01-history.html).
The [body identity study](bodies.html) also exercises consumed and lost outputs.

The one-line version: **one timeline; every step lists what it creates; bodies
appear inline next to the step that made them; groups and the insert affordance
never move the steps.**

## Why one timeline

Fusion splits the two: a timeline of steps, and a separate object list of bodies.
That split is the problem — it is not obvious that a body is the thing *as it
exists at that step*. So:

- **The step is the step; the output is the thing.** Every step lists what it
  *creates* — a sketch, a datum plane or a body — and the chip is where you edit
  that thing, not the step.
- **Rolling back visibly pauses** the steps, and therefore the bodies, that no
  longer exist.
- **Components are out of scope.** A component is a namespaced set of bodies with
  its own timeline, which is a separate model. The only thing to protect now is
  the seam: a body id must be namespacable later as `componentId/bodyId`.

## The model

- A feature produces a **set** of bodies. Disjoint results stay separate bodies;
  results that share an edge fuse.
- A step's outputs are chips. The op prefix says how the step relates to the
  output:

  | Op | Meaning | Example |
  | --- | --- | --- |
  | `+` | the step **creates** it | `+ ○ body` (extrude new body), `+ ⊡ base profiles` (sketch) |
  | `→` | the step **references** it | `→ ○ body` (join), `→ ○ body` (cut/intersect) |
  | `−` | the step **consumes** it | `− ○ ~~lid~~` (merge lid into body) |

  The chip does **not** encode which boolean ran. A cut and an intersect both
  reference the surviving body with `→`; the operation word lives in the step
  meta (`through all · cut`, `12.0 mm · intersect`). Do not use `−` for a cut:
  that glyph already means “consumes this body”. See
  [`BOOLEANS.md`](BOOLEANS.md).

- The **type icon** is a small dot before the name: dashed square = sketch /
  profile, circle = body, diamond = midplane / datum plane. It is centred on the
  text's x-height with `vertical-align: middle` — font-relative, never a tuned
  pixel offset (see [Chip anatomy](#chip-anatomy)).
- **Double-click a chip to rename it**, exactly like a step name. Sketches and
  planes rename the same way.
- **Selecting a body chip** washes that solid at the current history position and opens an anchored popover. The name field spans the available width. Rename sits beneath its right edge with the same highlighter underline as Apply. A thin rule separates this form from the body actions below. Rename updates every chip for the same body. The adjacent eye saves visibility. Isolate temporarily shows just that body. End isolation restores each eye’s saved state.
- **Appearance** opens at the creating chip. Material, colour and finish preview on the solid. The Colour card shows eight named swatches in two rows of four. A check identifies the current swatch, and Custom colour… opens the native picker. A custom value shows its hex code. Default restores the inherited or default appearance. Apply saves the look as one undoable edit. Cancel or Escape restores the saved appearance. The body keeps its look through downstream operations and file round trips.
- **Move** previews exact world X, Y and Z distances in millimetres. Apply inserts a history step at the cursor, or appends one when the full model is visible. Selecting that step opens the same editor. The step references the moved body with `→`.
- **A consumed body strikes through**, but only its **name** — the `−` and the
  type dot stay legible. It is visual only, not selectable.
- **Identity breaks visibly.** If an edit merges two bodies, a downstream step
  that targeted one of them loses its body: ink, a dotted rule and a `!`, with
  `reselect` / `open sketch`, exactly like a lost face. This is derived input
  (`lostFaceRefs`-style), never document state.

## Steps

- **The head is `NN · KIND` on one line** — index, a middle dot, then the type.
  The same middle dot separates the meta line's properties (`XY · 2 profiles`), so
  the two lines rhyme. This saves a line of vertical space.
- **A step's identity is stable; the number it shows is its position in the
  timeline.** Inserting a step in the middle renumbers the *display*, not the
  step. Paused styling and the 3D stage key off position, not identity.
- **Opening a document selects no step.** The cursor starts empty
  (`activeFeatureId = null`), the full document renders, the track is scrolled to
  its end, and no step or feature popover is active. Selecting a step is explicit.
- **Escape at rest clears the cursor.** Once there is no menu, editor, gesture,
  tool or selection left to cancel, Escape clears the active step:
  no step, full document, track at the end. This is the quick way back to the
  finished model.
- **A soft wash behind the drawing and an underline on the name mark the cursor.**
  Centre the wash and fade it to paper on every edge. A single point and an
  empty sketch keep the same drawing slot, hit area and baseline as a solid.
- **The step menu opens explicitly.** Selecting a step shows its history prefix.
  Its three-dot button opens Suppress (or Unsuppress) and Delete… at that step.
  Delete names the downstream steps that would also be removed. Cancel preserves
  them, and Undo restores a confirmed deletion. Parameter editing and inline rename
  keep their own entry points. Moving a step begins with a drag.
- **Lift the workshop drawing to move a step.** Its reserved area is the grab
  target even for a single point or an empty sketch. A click selects the step.
  Crossing the drag threshold lifts the drawing with its step name. The slot
  stays in place while the user aims. Group membership determines which steps
  can be lifted (see [Groups](#groups)).

## Groups

- A bracket spans a contiguous group. Its disclosure folds the members into a
  compact stack with the name and count. Clicking the name opens the same
  anchored rename/disband editor in either state. Disband preserves the step
  order and offers Undo. Groups are flat.
- Collapsing the group that contains the cursor clears the cursor and displays
  the full model. Collapsing another group preserves the displayed prefix.
- A drawing dragged to a legal **gap** reorders. Draw a caret at the landing
  position. A blocked gap gives the dependency by name, e.g. “Base plate needs
  Footprint first.” Cancelling a drag leaves history untouched.
- Dropping on an **adjacent step** brackets the pair or joins the adjoining
  group. During an edge member's drag the group header offers **Lift out**. The label has an opaque paper
  background over the bracket and uses the highlighter when targeted.
  Releasing there keeps the step beside its former group. A middle member stays
  in place so a group cannot split in two.
- **A one-step group dissolves.** When the second-to-last member leaves, the group
  disappears and the remaining step is alone and ungrouped.
- **Grouping is the same object as a timeline group in Fusion** (used 10× in the
  real part), so this is not a nicety — see `BACKLOG.md`.

## Insert

A pencil arrow connects adjacent drawings. Hovering or keyboard-focusing the
join crosses its shaft to form the insert `+` while the arrowhead stays visible.
Reserve the space in every gap, including between group members. On touch,
expose the insert cue without hover. At either end a dot becomes a plus centred on the same point. Keep the menu pointer aligned with the centre of the visible mark.

- **Clicking a gap selects the step before it**, then opens the insert menu — so a
  click on a far-away gap re-anchors first.
- **The menu lists everything you can insert** — `sketch` and `plane`. **Extrude
  is not in the menu**: it is created from the sketch step's own chip, because it
  needs a sketch to consume.
- **The new step lands at the gap**, not at the end — and if the step before it is
  in a group, it lands **inside that group** (drag it out later if you don't want
  it there).
- **Escape or a click outside closes the menu.**
- **There is a gap before the first step too**, so a step can be inserted at the
  very start.
- **Blank timeline paper clears the history cursor.** Click unused space in the
  group band, between steps away from the pencil mark, or beyond the history to
  close the active control and show the full model. Keep the current horizontal
  scroll position. The timeline background replaces the dedicated start/end
  deselect targets. Both endpoint insert marks remain.
- A step, chip, group control, popover or insert mark owns its click. A scroll,
  cancelled drag or completed drop keeps its own outcome. During a move, the
  join can use the full gap height as a drop target.
- **Tooltips:** the gap says `Insert a step here`; the group controls say
  `Collapse group` / `Expand group`.

## The baseline (heights and alignment)

Sketch drawings use the actual curves and points on their support plane. A datum
shows its orientation and supporting planes. A built solid step shows an oblique
hidden-line drawing of the body at that point in history. The app requests the
drawing after the model preview and reuses it when later steps pause. A step
without a built solid uses its operation symbol.
The title and output label determine step width. Short labels stay compact and longer names can grow up to a cap. At the cap the text truncates and the eye stays reachable. Contextual shortcuts share the summary row and do not widen the step.
Selecting a step moves history to that step. Its drawing, neighbours and
insert gaps keep their positions when the editor opens or later steps pause.

Show one output chip directly. Stack exactly two chips, aligned at the left edge.
The first visible pair adds a second row to the strip. Step drawings, arrows and menus stay aligned.
Three or more chips share one count pill and take one row. Count created, referenced and consumed bodies alike.
Use `+ 24 bodies` when all are created and `3 bodies` for a mixed list.
The pill opens a bounded, scrollable list. Each live body keeps its own controls and eye.
A consumed body has a struck-through name and no actions.

These are what stop the timeline looking broken as groups and insert points come
and go:

- **Every step is the same height, grouped or not.** The first group adds a
  shared bracket row above all steps and insert gaps. That row stays while a
  group is collapsed. Disbanding or dissolving the last group returns the space
  to the stage.
- **Indices align** across grouped and ungrouped steps, and the step **bottoms
  align**.
- Horizontal rules separate the stage readout, history and timeline footer.
  Focus, suppression, an open panel and a large output count preserve the band heights.

## The bottom status line

The line above history pairs stage health with view controls. The ruled footer
below history carries brief history feedback such as a blocked drop, a disband
with Undo, or file status. It can be quiet at rest. Step management lives in the
step menu. Further uses of the lower line remain open.

## Where timeline controls open

- The multiple-body list opens at its **count pill**. An individual output's controls
  open at that output chip. Editing a body from the list, including appearance,
  keeps the same anchor. Returning to the list restores its scroll position and
  the selected body row.
- The **group name** anchors the group editor in both expanded and collapsed
  states. The disclosure control folds the group. A step's editor belongs to its
  step. Anchor the insert menu to the visible `+` on the pencil line, including
  the leading and trailing insert points. Keep that mark visible while the menu
  is open.
- Prefer the space just above the trigger. Flip or shift near an edge and keep
  the owner visibly marked. The panel floats over the work surface so opening
  it preserves timeline geometry. It follows its trigger during horizontal
  scrolling until the user drags the panel to a chosen position.

## Chip anatomy

- The label and the eye share one thin pill outline. A vertical rule separates their hit targets. The eye keeps its width when a long label truncates. Hover and keyboard focus mark the individual segment.
- The op, dot and name sit inline inside the label. The type dot uses
  `vertical-align: middle` — which by definition aligns the dot's midpoint to the
  baseline plus half the parent's x-height. That is correct for whatever monospace
  the viewer has; **do not replace it with a tuned `top` offset** (that was tried
  and it broke on a different font).
- Spacing between the op, the dot and the name is a margin on the dot, not a flex
  `gap`.

## Implementation status

The app implements the drawing strip, discrete history cursor, paused
steps, output labels, pencil-arrow insert menus and background deselection. Lift a
drawing to reorder. A blocked drop names the dependency. The step menu offers
suppression and a named cascade-delete preview. Undo restores deletions and moves.
The sketch and datum eyes control their own output. Each New body extrude or revolve owns a body eye. Later references share that creator’s visibility, and other bodies remain independently pickable. Hiding an output leaves the history cursor and solid geometry intact.
Groups support adjacent-step drops, Lift out, disclosure and anchored rename/disband.
Group names and membership round-trip with the part. [Persistence decision](../decisions/0007-timeline-groups.md)
A two-body extrude shows both pins directly. A successful plane split lists its two halves and consumed original in the count pill. [Split identity](../decisions/0010-plane-split-identity.md)

A missing explicit body input has a dotted chip on the dependent step. Open it to edit the source or choose a replacement in the feature editor. Restoring the original output makes the chip live again.

## Decided

- **No silent fallbacks.** When an operation cannot do what it was set to do — a
  `join` with nothing to join, a reference that lost its body — say so. Do not
  quietly change the operation or retarget the reference. There may be rare
  exceptions, but none have been found; assume "surface it" until one is.
- **A join that cannot join does not silently change the operation.** The draft's
  default is `new body` when there is nothing to join and `join` when there is a
  body; that default is visible in the operation row. Once the user has chosen an
  operation, an impossible join is a visible error — the control does not move to
  `new body` behind their back. An applied feature still reports a *lost
  reference* rather than retargeting.
- **Lost-body recovery offers follow-the-merge.** When a merge steals a downstream
  step's body, `reselect` alone is a dead end — the body it wanted is gone. Offer
  to retarget the reference to the surviving body, with `reselect` as the escape
  hatch.
- **Insert at the very start** is supported (a gap before the first step).
- **Visibility is a split button on the chip.** The left part of a chip selects
  the thing; the right part is a small **eye** glyph (outline = shown, struck
  through = hidden) with a tooltip. It works for a body, a sketch or a plane
  alike, and it is the **only** visibility control — there is no hide-the-step.
  No hover (undiscoverable, no touch) and no popover (too many clicks to hide
  several). See [`bodies.html`](bodies.html).
- **Selection filters are one row that follows the tool.** The selection popover
  only exists once something is selected, so filters and Select Other need a home
  *before* that: a **tool options row** under the tool line holding the current
  tool's options. **One filter at a time** (no multi-select checkboxes), the
  **create variants share the row** (centre-point vs two-point circle, and so on),
  and the **select tools come to the model view too** with their own filters
  (`edges` / `faces` / `bodies`). The row follows the *tool*, not the mode. See
  [`select.html`](select.html) for the sketch row and
  [`select-model.html`](select-model.html) for the model one.
- **A collapsed group needs only mark + name + count.** No peek (a body count, a
  mini stack). It is your own project, so the name is enough context.
- **Collapsing a group with the cursor inside is allowed, and clears the
  cursor.** The old "roll back first" refusal forced a pointless extra step;
  moving to the end is the same state as clicking the timeline background, so nothing is
  hidden or applied. This supersedes the earlier refusal rule.
- **Pattern / mirror / offset are sketch objects, not steps.** They are owned by
  the sketch step and listed at its output, the way a constraint persists. A
  body-level pattern / mirror / offset would be a history step — a separate, later
  thing. See [`index.html`](index.html) and [`README.md`](README.md).
- **A body move / copy is a re-editable feature**, like every other step. (Sketch
  move / copy stays a sketch object.) See [`transform.html`](transform.html).
- Body controls, Appearance, Move, Combine and Split open above the stage status line. The Direct leader leaves the initiating chip at its right edge, rises through the step gutter, then meets the nearest edge of the editor. Editing a saved operation uses its first output chip. A draft started at an insert gap uses that gap.
- Dragging the header parks the editor inside the stage. Scrolling history moves the leader with its owner. When the owner scrolls away, the line reaches the visible edge of history and the endpoint dot disappears.
- Extrude and Revolve show a temporary drawing at the actual insertion point as soon as the form opens, including while inputs are empty. The leader starts at that drawing. Apply gives the step its draft ID and position in the document. Cancel removes the temporary drawing. Re-editing connects to the saved drawing.
- **Combine** starts from an insert gap with two available bodies or from a body chip. Its target chip sits above its tool chip. The surviving target and kept tool use `→`. A consumed tool uses `−`, with only its name struck through. Selecting an earlier step restores the tool at that point in history.
- A linear body pattern starts with a single row. Choosing a second world direction adds a row count and signed pitch. The source occupies the first cell. A copy keeps its row and column when either count changes, so its body controls and downstream features still refer to that copy.
- **Body identity across a split** follows the backlog decision: a
  split mints **new body ids** carrying a role + geometry `TopoRef`, so downstream
  references can recover. See [`BACKLOG.md`](BACKLOG.md).
- **Only the body-creating step owns appearance.** It lives in that chip's
  popover; a later join or cut does not edit it.
- **A lost splitting plane or face follows the face-support precedent** —
  surfaced with reselect / revert, never a silent fallback.
- **A stale reference in a sketch object is surfaced**, not silently re-run.
  Provisional; revisit with a real case.

## Still open

- Whether every step shows its menu trigger at rest. Keep it reachable by
  keyboard and touch, with its space reserved in each visibility treatment.
- Whether the lower status line earns its space on a quiet document. Revisit
  after trying it with real saves, dependency errors and undo feedback.
