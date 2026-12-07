# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Find what slows down the agent loop.** Use the December 7 session’s timestamped tool calls and test traces. Compare the passing Lip and groove change (`be247b0`) with the failed test and retry during blend-edge selection (`e1d4023`). Measure elapsed time from edit to first feedback and to verified commit. Break out tool overhead, builds, browser startup, tests and repeated work, counting overlapping calls only once. Rank easy tweaks by minutes saved and rerun a comparable change to check the best one.
2. **Study where the cut editor opens.** Open the mounting-hole cut at its saved camera. Compare the current position with one that leaves both rims visible. Try dragging the editor and narrowing the window. [Current view](images/ui-audit/cut.png)
3. **Study measurements while rebuilding.** Change the plate height twice. Compare today’s status line with marking the last volume as previous or temporarily hiding it. Try both a quick update and a noticeable wait. [Current view](images/ui-audit/rebuilding.png)
4. **Study recovery from a lost target.** Reopen the plate with a missing mounting-hole target. Compare the current diagnostic with a named message that opens the target picker. Can you tell which step failed and which solid is still valid? [Current view](images/ui-audit/error.png)
5. **Study the sketch-only status line.** Add a free point in the first sketch. Compare “2 DOF” with and without “No body”, then edit a face sketch where a solid already exists. [Current view](images/ui-audit/sketch.png)
6. **Study Open and Import in the document menu.** Starting with a model open, try opening another editable document and inserting a STEP body into this one. Compare the existing grouping with placing the two commands together. [Current menu](images/ui-audit/document.png)
7. **Trace which walls a native offset moves.** Extend the rounded-rectangle trial with a downstream reference to the opposite wall. Compare a single pick with the explicitly selected tangent chain. Distinguish a wall that moved from a neighbour whose boundary was trimmed. Check signed displacement, successor references and the rebuilt downstream feature before proposing any change to the single-wall path. [Trial results](LIMITATIONS.md#u1--selected-face-offsets)
8. **Make the December 7 modeling changes easy to try from the Examples menu.** Prefer small, editable Geometry studies. Give each a named step to open or a short instruction for what to pick or change.

   - Shell a small closed case blank, split it, and save a paired lip and groove. Change the clearance and inspect the section.
   - On a mounting tab, vary the perpendicular gap between parallel walls, resize a symmetric pair of holes, and drag a straight edge tangent to a circle.
   - Project a curve from an earlier sketch and a body vertex into a new sketch, then offset a datum from a sketch profile. Edit the source and see what follows.
   - Reuse Rounded plate for face-boundary and tangent-chain blend picks, Bolt-circle flange for timeline origins (pick the body, a patterned hole face and its rim), and Enclosure clearance gauges for the supported bore and wall offsets. Add a new example only where an existing one cannot show the interaction clearly.

For each UI study, review the current interaction alongside the alternatives, then record the choice before starting the next study. Keeping the current design is a valid outcome.
