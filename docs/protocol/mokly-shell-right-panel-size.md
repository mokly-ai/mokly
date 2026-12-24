# Right Panel Size

The [right panel](./mokly-component-inspector-design.md#right-panel) floats
over the canvas on the wide layout, where the
[canvas stage](./mokly-shell-canvas-stage.md#canvas) places it. The reader sets
its width, and its content sets its height. In the
[compact layout](./mokly-shell-device-chrome.md#compact-layout) it is a sheet,
which has its own size.

## Width

On the wide layout, a separator on the right panel's left edge resizes it
from 240px to 480px without exceeding half the shell. In a shell narrower
than 480px, the 240px minimum wins and the separator shows only its grip.
A narrower shell keeps the reader's chosen width for when it widens again.
The separator is named `Resize panel` and names the panel that it resizes.
It shares the [catalogue separator](./mokly-shell-design-navigation.md#catalogue-panel)'s
grip, drag, keys, double click, and remembered width. Left widens the panel.

Every tab of the panel, also a
[host tab](./mokly-viewer-api.md#host-tab), shares this width and the
separator. A change of the current tab never changes the width.

Decision by Cal on 2026-12-11: the right panel resizes as the catalogue
does, because a deep Layers tree or a long prop value needs the width. Its
240px minimum fits the tabs and prop fields. The catalogue's 192px minimum
would crowd those controls.

## Height

On the wide layout, the panel is as high as its head and the selected tab's
content, also a host tab's. Its top edge stays in place, and its full height
ends 8px above the canvas's bottom edge. Content that needs more scrolls
inside the panel's body, while the tab strip stays in place. A change of tab
or of the content moves the bottom edge to its new place in 200ms. A change
of the window's height, of the panel's width, or of the Layers separator
applies at once, and so does each change under `prefers-reduced-motion:
reduce`. The stage and Fit do not follow the panel's height.

Decision by Cal on 2026-12-24: every tab fits its content, not only the tabs
that a reader reads, and with no least height, because an empty panel covers
the canvas.
