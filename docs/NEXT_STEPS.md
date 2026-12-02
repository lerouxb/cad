# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Build a small case and lid with the tools we have.** Use a rounded enclosure, a separate lid and a simple PCB clearance body. Cut the pocket with Keep tool, adjust one clearance with Offset Faces, then change the enclosure width. Check the fit, reopen the .cad file and export the solid. Record the first blocking operation. Use this as a representative trial of the [Disqo workflow](PLAN.md#can-i-build-the-disqo-enclosure-here-2026-12-02).
2. **Import one STEP solid as a body.** Add a history step for a self-contained vendor part. Preserve the source in the saved document and give the imported body a stable ID. Try importing a known-size part, moving it and using it as a kept Combine cutter after save/reopen. Give an explicit diagnostic for unsupported multi-solid inputs and failed storage.
3. **Rotate a body in Move / Copy.** Start with a world X, Y or Z axis through a specified pivot and an angle in degrees. Place an off-centre part, edit its angle, and check that a downstream clearance cut follows. Reuse the current Move editor and preview.
4. **Mirror a body across a world or named datum plane.** Keep the source and give the reflected copy its own stable ID. Use an asymmetric mounting tab so a translation or rotation cannot pass the check. Edit the datum and confirm that the mirrored tab and its downstream cut follow.
