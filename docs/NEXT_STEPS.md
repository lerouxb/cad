# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Audit the app and studies for LLM UI smells.** Open a document, edit a sketch, preview a cut and select its result on the timeline. Compare each surface with its study, including the status lines in idle, rebuilding and error states. Look for repeated instructions, decorative headings or badges, nested panels and motion that obscures a change. Record the clearest examples with screenshots and a proposed edit for each. [Study guide](mockups/README.md) · [LLM UI Smells](https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb)
2. **Find what slows down the agent loop.** Use this session’s timestamped tool logs and test traces to reconstruct one passing change and one failed-test retry. Measure elapsed time from edit to feedback and from edit to verified commit. Separate tool-call overhead, builds, browser startup, test execution and repeated work, counting overlapping calls only once. Rank easy tweaks by minutes saved and rerun a comparable change to check the best one.
