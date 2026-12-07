# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Find what slows down the agent loop.** Use the December 7 session’s timestamped tool calls and test traces. Compare the passing Lip and groove change (`be247b0`) with the failed test and retry during blend-edge selection (`e1d4023`). Measure elapsed time from edit to first feedback and to verified commit. Break out tool overhead, builds, browser startup, tests and repeated work, counting overlapping calls only once. Rank easy tweaks by minutes saved and rerun a comparable change to check the best one.
