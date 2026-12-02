# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Make browser saves reliable for real PCB files.** The 3.16 MB Wristle STEP is embedded in both the current-document save and its library record. Store one durable copy per document. Verify reload, switching files, legacy saves and recovery from an interrupted or quota-limited write.
2. **Import several placed solids in one STEP step.** Select the Wristle board and a side switch together. Embed the file once, preserve their names and supplied placements, and give each its own body chip. Use the switch for a kept case cut and verify the cut and both identities after reopening.
3. **Extrude up to a parallel face or datum.** End a case standoff at the board underside. Move the board and check the rebuilt height. Removing the target should identify the missing reference and let the user pick another.
4. **Align two planar faces.** Place an imported part against a case ledge with a signed clearance. Preview the moving body, preserve its ID and verify the gap with Measure after reopening.
5. **Add a circular body pattern.** Reuse the Move rotation axis and pivot controls. Space a gauge pin through a full turn or a partial sweep. Keep each surviving copy’s identity when the count changes and verify a downstream cut.
