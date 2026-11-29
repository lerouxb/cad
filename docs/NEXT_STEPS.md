# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Change the support of an existing sketch.** Reopen the support picker on a healthy sketch. Offer world planes, earlier datums and earlier planar faces. Preview with the sketch’s local geometry intact. Check that Apply moves its downstream extrusion, Cancel restores the part, and Undo survives a subsequent rebuild. [M4](PLAN.md#m4--sketch-supports-datum-planes-and-faces)
2. **Give timeline groups a document model.** Record the persistence and undo decision, then implement named, contiguous groups of existing step IDs. Check older files open ungrouped, groups round-trip in `.cad`, and deleting or moving a member dissolves a singleton without changing the solid. [Timeline groups](showcase/TIMELINE.md#groups)
3. **Use groups on the timeline.** Drop a drawing on an adjacent step to group, in a legal gap to reorder, or on Lift out to leave. Give the group separate disclosure and rename/disband controls. Check insertion inside a group, cursor behavior on collapse, fixed step height and undoable disband. [Timeline contract](showcase/TIMELINE.md)
