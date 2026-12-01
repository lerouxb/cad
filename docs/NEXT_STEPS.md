# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Update dependencies and retire the OCCT workaround.** Review the pinned packages in compatible groups. Start with `brepjs` and `occt-wasm`. The [shared-shape bug](https://github.com/andymai/occt-wasm/issues/462) was fixed in [5.17.0](https://github.com/andymai/occt-wasm/releases/tag/v5.17.0), with a [split-face follow-up in 5.17.1](https://github.com/andymai/occt-wasm/releases/tag/v5.17.1). On a compatible release containing both fixes, remove the BREP copy in `mergeSameDomain`, repeat a fuse on the same cached base, verify existing face picks after the merge, and run precommit.
