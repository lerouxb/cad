# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Profile the populated Wristle PCB import.** Measure opening the example and reopening its saved document in Chromium. Separate STEP reading, building the solids, and drawing the first complete view. Record peak memory where measurable and the IndexedDB footprint. Compare the 152-solid board with the 10-solid fixture so the timings show where to focus. Keep this as an on-demand benchmark.
2. **Make the workspace fit smaller screens.** Open a sketch and a feature dialog at phone and tablet widths. Adjust the header, tool rows, dialog sizing and timeline CSS so Apply, Cancel and the timeline chips stay reachable in portrait and landscape. Check the desktop layout too.
3. **Split a body at a planar model face.** Let the user pick the PCB seating face as the parting plane for an enclosure blank. Reuse the plane-split preview and signed outputs. Check that moving the reference face moves the split, and that removing it offers repair while preserving the original blank.
4. **Pattern a body in two directions.** Extend the linear body pattern with a second world axis, count and pitch. Make four mounting-post blanks from one in a 2 × 2 grid. Widen it to 3 × 2 and verify that a later operation still targets the same post after saving and reopening.
