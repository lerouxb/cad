# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

**Make a row of mounting holes from one sketch circle.** Follow the
[sketch layout decision](decisions/0004-sketch-layout-operations.md) and the
[rectangular pattern study](showcase/index.html).

1. **Derive a one-direction rectangular sketch pattern.** Store the source curve IDs,
   sketch X or Y direction, count and spacing on the sketch feature. Migrate existing
   files to zero operations. Generate exact copies from the solved source geometry
   with stable instance IDs. Check that editing the source or spacing moves the
   same instances and that saving and reopening regenerates the same profiles.
2. **Create and re-edit the pattern in the sketch editor.** Select the source curves,
   choose Rectangular pattern, and preview the count and spacing with faint dashed
   copies. Apply creates one undo entry. Reopen the operation from the same sketch
   and use the same controls. Cancel restores the original pattern. The timeline
   continues to show one sketch step.
3. **Cut and revise a row of three holes.** Expose the derived profiles to the
   existing model-view profile picker. Select the three circles and cut through a
   plate. In the same browser journey, edit the pattern spacing and check that
   the hole centres move. Change the source diameter and check the rebuilt cut
   volume. Keep the geometry and identity cases in unit tests.
4. **Extend the rectangular pattern to a grid.** Add an optional second sketch
   direction with its own count and spacing. Switch a row to a 3 × 2 grid and
   back, keeping the first row’s profile references stable.
5. **Circular sketch pattern.** Lay out a bolt circle from one hole and a picked
   centre. Use the same preview and editor for count, full turn or partial angle,
   and rotating the copies. Exercise orientation with a slot. Re-edit the angle
   and check that the downstream cut follows.
6. **Sketch mirror.** Reflect selected curves across a sketch line or reference
   axis, with the option to keep the originals. Preview a half-profile with an
   arc, then move its construction centreline and check the mirrored outline and
   extruded solid. Reopen or cancel from the same sketch.
