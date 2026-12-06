# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Extrude from and to picked parallel faces with signed offsets.** Use independent Start and End picks. Try the face-backed nut pocket start (−2.5 mm) and display recess end (−1.75 mm), reverse an offset, then move or remove the referenced face and reopen. [Fusion extrusion settings](FUSION_AUDIT.md#extrude-dialog-settings)
2. **Repeat cuts that stop at a parallel face.** Start with two mirrored button-side holes on a small case. Change the end face and verify the cuts still meet it. Try a station that misses it and make that failure repairable. [Disqo audit](FUSION_AUDIT.md#mirrors-and-patterns)
3. **Measure a bolt circle.** Select circular rims on Bolt-circle flange. Report the pitch-circle diameter and the angular gaps, including one missing station.
4. **Skip circular cut stations.** Leave a hole out of the flange pattern. Check edits to count, sweep and the bore axis, plus reopening the file.
5. **Study which timeline steps light up when geometry is selected.** Pick the flange body, the cylindrical face of a patterned hole and its rim. Compare subtly marking the step that created the body, the step that introduced the selected geometry, and any later step that reshaped it. Try selecting two edges with different origins and collapsing a group around a related step. Keep the history cursor, model and timeline layout steady as the highlight changes.
