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
