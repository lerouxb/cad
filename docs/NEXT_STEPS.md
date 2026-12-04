# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Find where the PCB drawing time goes.** The [Wristle benchmark](TESTING.md#populated-pcb-import-benchmark) measured 3.1 s from the start of meshing to receipt of the full scene. Time face triangulation, edge and picking data, and worker-to-page delivery separately. Report transferred bytes and median phase times over several opens and reloads for both the 10- and 152-solid fixtures. Keep the benchmark on demand.
2. **Trial display-mesh reuse on a saved PCB.** Cache the unchanged imported parts’ display data across a reload. Compare cold, warm and cache-evicted opens with the same benchmark, including peak browser memory and IndexedDB growth. Check face picking, source colours and exact fit results, then edit a part or change mesh tolerance to exercise invalidation. Keep the embedded STEP as the rebuild source.
3. **Study fastener holes on an enclosure post.** Try placing a hole from a sketch point on a mounting post. Compare a clearance hole in the lid with a tap-drill hole in the post. Settle how to pick the target body, set depth or Through all, and show the diameter before building the feature.
4. **Repeat one cut around a bolt circle.** Start with a single through-hole extrude cut in a flange. Pattern that cut about a world axis on the same body. Change the hole diameter and count, reopen the file, and check the rebuilt holes and volume.
