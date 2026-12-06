# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Make Enter run the active dialog’s primary action.** Check feature, sketch and body dialogs against [the keyboard contract](showcase/MODES.md). With an edited field focused, Enter should use its latest value and follow the same validation, preview and undo path as clicking the primary button (Apply, Revolve or the action named by that dialog), exactly once. Enter must respect the button’s disabled state. Check exceptions such as confirming a picker choice or composing text, and document where Enter has a different job.
2. **Save a named section through the enclosure.** Capture the current section plane and offset in the document. Reopen the file and restore the same slice through the PCB and lid to check their clearance.
3. **Chamfer a corner in a sketch.** Start with two straight edges and an equal setback. Keep the outline closed, make the setback editable and verify that an extruded enclosure outline follows the edit.
4. **Create a datum axis from a straight model edge.** Pick the edge, show the axis in the model and give it a timeline chip. Verify that it follows a changed enclosure edge and offers reselect if the edge disappears.
