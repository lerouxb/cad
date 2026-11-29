# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Keep selected sketch profiles stable after solving.** Reproduce the radio grille case where a tiny movement at a shared arc endpoint changes a region ID. Verify that all five slots survive a rebuild and a save/reopen, including a file that already uses the older IDs. [Profile plan](PLAN.md#m2--profiles-and-solids)
2. **Repair a lost fillet or chamfer edge in place.** Use the shell opening’s reselect interaction. Mark the affected edge row and pick its replacement on the body immediately before the blend. Verify that the other edges survive, Cancel restores the original inputs, and an impossible radius or distance still gets its own diagnostic. [Pick contract](showcase/PICKS.md)
3. **Extend the same repair to Offset Faces.** After an upstream edit removes one selected face, replace just that face and preview the original signed distance. Verify Apply rebuilds the offset and Cancel restores the original face list. [Offset contract](showcase/OFFSET_FACES.md)
