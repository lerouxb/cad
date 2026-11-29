# Next steps

Short-horizon queue. [`PLAN.md`](PLAN.md) remains the long-term milestone source
of truth; this file is the step-by-step list of what to do next.

- Add short-term priorities under **Now** (or a new topic section below it).
- Keep one item in **Doing** at a time.
- One item = one reviewable change. Verify it, then commit it on its own; do not
  mix unrelated code, tests and docs in the same commit.
- Move finished items to **Done** with the date and commit hash.
- If an item grows beyond a few days, split it here before starting.

## Now

Work through these in order. See the [design audit](DESIGN_AUDIT.md) for the
study references and the evidence behind each item.

1. [ ] **Correct body health wording.** Use B-rep validity for the stage and
   export labels. Show shell count and build-volume fit separately. Keep STL
   and STEP eligibility unchanged and update the export test.
2. [ ] **Start revolve from a sketch step.** Open the existing model-stage
   draft with profile picking active. Require a profile and in-plane axis
   before Apply. Cover entry, cancel, and apply in Chromium.
3. [ ] **Recover one lost shell input.** Start with a shell whose upstream edit
   removes an opening face. Mark the missing input in its row and let the
   user replace it through the existing face picker. Verify that Cancel
   restores the original inputs.
4. [ ] **Decide the new-sketch support picker.** Try world-plane, planar-face,
   and datum sketch creation on one part. Choose between the study's unified
   list and the single-candidate pick pattern, then update PICKS and the plan
   before changing the UI.

## Model-stage feature drafts

[`showcase/DRAFT_VIEW.md`](showcase/DRAFT_VIEW.md) describes the shipped
model-stage workflow and its follow-ups.

- [x] **8. Open feature drafts on the model** — no kernel, document or schema
  change; the existing preview/rebuild is the engine. Drafts are model-only
  with model profile/axis picks, the preview background rule, plane-aware
  oblique framing/`look at sketch`, the overlay references/plane quad, the
  all-region wash, hover, box/lasso, the height arrow and the angle-arc knob.
  - [x] `look at sketch` is a **camera preset** (normal to the plane, still in
    the model). Drafts are model-only: the profile/axis rows never switch back
    to the sketch stage. The preset uses the plane's +Y as camera up so a Z-up
    normal view does not roll; `fit` restores the Z-up convention.
  - [x] New extrude/revolve drafts and existing revolve editors open on the
    model with an initial fit; the profile/axis picks work in the model and never
    switch to the sketch stage.
  - [x] A background press on an extrude/revolve preview is a no-op (the canvas
    is the orbit surface); footer cancel, Escape and the timeline are the exits.
    Ordinary face/edge picking is suspended while the preview owns the canvas
    (`8967f0d`).
  - [x] Frame the camera on the **sketch plane + preview** (oblique drafting
    view) rather than only fitting the body; keep the normal sketch camera
    available in the sketch stage. The direction is derived from the resolved
    plane frame (`Viewport.frameDraft`) and frames once per draft/editor, not on
    a value drag. `look at sketch` turns the camera normal and `fit` returns to
    the drafting view. E2E covers a right-face sketch draft.
  - [x] Draw the source sketch as a read-only draft overlay on its resolved
    frame: selected regions, user edges and construction, plus the fixed X/Y
    references clipped to the drawn extent. No dimensions, constraint marks,
    grid or sketch selection.
  - [x] A faint plane quad marks the draft's sketch plane (padded to the drawn
    extent); it is view-only and disappears with the draft.
  - [x] While a preview owns the canvas, the ordinary model tools and the
    filter row are disabled, and their shortcuts are inert. Once the profile
    pick is armed, select/box/lasso are its click/window/crossing cursors
    (measure stays disabled) and the row shows the quiet `done`.
  - [x] Model profile pick, first slice: the form row is `pick`/`done`,
    `onProfilePick` projects a click onto the resolved plane, `regionAtPoint`
    resolves the face, plain toggles and Shift adds. Escape exits the pick
    first, Enter is `done`, Delete clears the set, and the empty click is a
    no-op. While picking, every face is washed (selected highlighter, the rest
    quiet, voids fainter), the face under the cursor is emphasized, and the
    preview ghosts so the plane is readable. The model form offers the same
    **all** / **voids** bulk helpers while picking; an existing feature also
    gets `auto` (a new feature requires an explicit profile).
  - [x] Model profile pick works on an existing **extrude** editor too: the
    first plain click replaces a derived auto selection with the clicked face;
    later clicks toggle the explicit list, and cancel restores the baseline.
  - [x] Model profile pick supports box (window) and lasso (crossing) on the
    plane: the viewport projects the marquee to local coordinates and the same
    replace / Shift-toggle rules as the sketch region marquee apply.
  - [x] In profile mode, show **all** regions (selected highlighter, other
    faces quiet, voids fainter), draw the user edges/construction, and ghost the
    preview while a pick is active so the plane is readable; the preview is
    solid while tuning values. Region hover emphasizes the face under the
    cursor.
  - [x] Reuse the axis candidate pick in the model: the axis row arms a model
    point pick, resolves the nearest sketch line / X/Y reference within a
    plane-local tolerance, and sets the axis without leaving the model.
  - [x] Axis candidates are drawn in the model while the pick is armed: every
    user line and both X/Y references get the highlighter block + ink; the
    canvas exposes `data-sketch-axis-candidates`.
  - [x] The chosen axis is an infinite dashed highlighter+ink line through the
    sketch plane (`data-draft-axis`), so the profile side is obvious.
  - [x] Axis candidate hover: the candidate under the cursor gets a stronger
    highlighter wash (`data-axis-hover`).
  - [x] Partial-angle preview: a partial revolve draws the end profile as a
    ghost and an angle arc around the axis (`data-revolve-end`); the arc's knob
    is draggable and sets the same angle as the field (`data-angle-handle`);
    360 hides the preview and the knob.
  - [x] Add the draft input state to the model tool options row: the ordinary
    tools are read-only, the note reads `profiles · click a region` while
    picking, and the row has the quiet `done`. The `look at sketch` preset is
    in.
  - [x] On-geometry height arrow: a draggable highlighter arrow for a blind,
    one-sided extrude (`data-extrude-handle`), live for drafts and editors;
    symmetric/through-all and a pick mode hide it.
  - [x] Removed the legacy sketch-stage region panel / `profileMode` and the
    sketch region marquee; the model pick is the only route.
  - [x] `MODES.md` S10/S11/M17 and the D8 background rule are updated; the
    model rows are authoritative and the legacy sketch rows are marked
    unreachable. Tests cover model preview entry, region add/remove + list, the
    in-plane axis pick on the model, a background no-op and an invalid/lost axis.

## Candidates (not ordered)

See the [design audit](DESIGN_AUDIT.md) for evidence and milestone-level gaps.

Add a candidate here when it is worth remembering but not yet ready to start.
Move it under **Now** when it becomes the next priority.

- Add a built-in example whenever a new geometry/feature slice lands; the
  header `example` menu is now the fast manual-QC path.
- Offset slider ceiling: derive it from the shortest adjacent dimension.
- Offset tangent-chain selection helper: expand the pick to tangent faces
  using the existing offset validation.
- Extend lost-input recovery to offset faces and edge blends after the shell
  slice establishes the interaction.
- Section Analysis: view-only overlay vs history/visibility decision.
- Constraint marks: keep the screen-space checks in the e2e suite when adding
  a new mark shape (`vector-effect` on each stroked child, not the group).

## Contained wins

These are planned small, self-contained changes: no kernel or schema dependency,
no open design decision, and one commit each. Good fill-in tasks while a larger
UX slice is blocked.

- [x] **Support-picker row details** — show the face role + area and the datum
  definition (e.g. “between faces”) in the existing support list. The pending
  “untitled” history row is still a separate timeline state (`c528793`).
- [x] **Revolve angle presets** — 90° / 180° / 270° / 360° quick buttons beside
  the angle field, calling the same `onAngle` (REVOLVE O4). No kernel change
  (`c9824ee`).
- [x] **Dimension double-click makes it sole** — if the label is part of a
  multi-selection, select only that dimension before opening the inline editor
  (SELECTION O3). The label's plain press already collapses the set, so this
  was a regression test, not a code change (`7c7185d`).

## Doing

- Nothing in progress.

## Done

- [x] 2026-11-29 — Ported the [workshop timeline](showcase/TIMELINE.md) to the single-body app.
  Fixed drawing slots cover empty sketches, lone points and solids. The step menu
  handles suppression and previews cascading deletion by name. Pencil-arrow inserts
  open at the plus, and clicking spare paper clears the cursor in place. Lifting
  a drawing reorders at a legal gap or names the blocking dependency.

- 2026-11-12 — model-only draft picks: profile hover/box/lasso, axis
  hover/candidates/infinite axis, the partial-angle end profile and draggable
  angle arc, the draggable height arrow, and the legacy sketch region-panel
  removal.
- 2026-11-11 — model drafts choose `join` only when a body exists (extrude or
  revolve) and disable `join` on a new feature with no base.
- 2026-11-11 — dimension double-click sole-selection regression (`7c7185d`).
- 2026-11-11 — support-picker face/datum details (`c528793`).
- 2026-11-11 — revolve angle presets (`c9824ee`).
- 2026-11-11 — complex stepped-shaft revolve example with an arc groove and a
  Pappus volume check (`9e6368d`).
- 2026-11-11 — header example menu with 11 built-in revolve/offset/blend/shell
  fixtures and exact-volume e2e (`bd9fe56`).
- 2026-11-10 — offset an inner wall of a shelled body, covering O8's planar
  case (`5580fe3`).
- 2026-11-10 — offset draft shows the dashed source face and normal arrows
  (`3108cce`).
- 2026-11-10 — offset faces support blind holes and partial cylinders with
  planar radial caps (`b58f5d7`).
- 2026-11-10 — offset faces follow slanted planar neighbours with a ruled loft,
  including holes and both out/in (`496b42c`).
- 2026-11-10 — offset-face rejection diagnostics name the blocking neighbour
  and the workaround (`a67c044`).
- 2026-11-10 — constraint-mark stroke width stays screen-space at zoom
  (`138641b`).
- 2026-11-10 — study contracts synced with implemented behaviour (`ea00a30`).
