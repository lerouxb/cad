# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Prove the enclosure clearances.** Exercise Offset Faces on a PCB pocket, a glass seat, a gasket recess and a battery pocket. Record the chosen trial allowance and the measured gap for each. Start with a flat wall and a rounded seat. If a rounded seat fails, keep the smallest failing case and fix that geometry or document a verified sketch-offset-before-fillet workflow.
2. **Export the case and lid independently.** Add a body choice to STL and STEP export at the current history step, with the whole model still available. Show the selected body's bounds and checks. Export the lid by itself with the PCB visible and verify that the STEP reopens as one lid and the STL has the lid’s dimensions.
3. **Study and implement a section view for checking fit.** Try a section through the assembled lid, board and standoffs. Start from a datum or planar face, slide and flip the plane, and settle how Hide, Isolate and picking work on the exposed side. Closing the section should restore the model view. Check that the document history and exported solids stay intact.
