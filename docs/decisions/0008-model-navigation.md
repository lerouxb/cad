# ADR 0008 — Model-view navigation

Accepted, 2026-11-30.

The model stage owns one camera target. The stage and cube rotate around it.
Upright is the default. A drag turns around world Z and pitches around the
camera’s horizontal axis, carrying the heading through a pole. Free orbit also
allows roll. Clicking a face, a plane label or Home explicitly requests an
orientation. Home sets an isometric direction at the current magnification.

Perspective is the initial projection. Switching to orthographic matches the
visible height at the target, so a part stays framed while its foreshortening
changes. Both projections use the active camera for drawing, picking and draft
handles. The sketch editor keeps its existing plane-local view.

The widget starts visible with guides off. View options groups Orbit, Projection,
Display and Guides. Body edges start visible. Turning them off preserves edge
hover and picking. Orbit mode, projection, body-edge display, guides and widget
visibility are browser preferences. Hiding the widget leaves a small
View button in the same corner. Preferences survive opening another part and
do not add document history. [Interactive study](../showcase/orientation.html)
