# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Trial display-mesh reuse on a saved PCB.** Cache the unchanged imported parts’ display data across a reload. Compare cold, warm and cache-evicted opens with the same benchmark, including peak browser memory and IndexedDB growth. Check face picking, source colours and exact fit results, then edit a part or change mesh tolerance to exercise invalidation. Keep the embedded STEP as the rebuild source.
2. **Study fastener holes on an enclosure post.** Try placing a hole from a sketch point on a mounting post. Compare a clearance hole in the lid with a tap-drill hole in the post. Settle how to pick the target body, set depth or Through all, and show the diameter before building the feature.
3. **Repeat one cut around a bolt circle.** Start with a single through-hole extrude cut in a flange. Pattern that cut about a world axis on the same body. Change the hole diameter and count, reopen the file, and check the rebuilt holes and volume.
