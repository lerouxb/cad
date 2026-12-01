# Next steps

Work from the top. Remove each item once verified and committed. Longer-term work lives in [PLAN.md](PLAN.md).

1. **Choose the body colour layout** from the [palette-first appearance study](../work/body-colour-palette.html), then implement it in the body editor. Keep live preview, Custom colour, Default, Cancel and Apply.
2. **Study draggable dialogs with leader lines.** Replace the popover arrow with a line from the dialog to the item being edited. Keep both ends attached as the dialog moves. Try three cases in the study:
   - Open a body editor, Move or Combine just above the timeline, leaving its contents visible. Connect the dialog to the relevant body output chip.
   - Show a temporary timeline step as soon as an Extrude or Revolve preview starts. Connect the dialog to that step, keep it in place on Apply and remove it on Cancel. When editing an existing feature, connect to its existing step.
   - Open a sketch dialog near the selected geometry and connect it to that element. For a multi-selection, try the first selected element as the anchor. Check placement near the edge of the viewport.
