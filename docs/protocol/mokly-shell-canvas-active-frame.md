# Shell Canvas Active Frame

Status: The Browse tab, the Layers tree, and the element selection are not built yet. [Milestone 18 of the element inspection plan](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the Browse tab, where Variants, a frame's label, and a highlight label make a frame active. It also keeps a frame's page from input in Inspect until the frame applies its Inspect state, and it adds the rules for the wheel, a pinch, a press, and a click over that frame meanwhile. [Milestone 19](../../plans/element-inspection.md#milestone-19-the-layers-tree) adds the Layers rows that make their frame active. [Milestone 8](../../plans/element-inspection.md#milestone-8-element-selection-ui) adds the element selection and keeps the frame active after an Escape that steps up the selection.

This continues the [canvas stage contract](./mokly-shell-canvas-stage.md#pan-zoom-and-fit)
for the one frame of the canvas that scrolls its document with the wheel.

## Which Frame Is Active

At most one frame of the canvas is active. Only the active frame scrolls its
document with the wheel. Every frame still takes clicks, hover and keys. These
rules hold in every tab of the
[right panel](./mokly-component-inspector-design.md#right-panel): the Browse
tab, Inspect, and Changes.

- A press in a frame's document makes that frame active. The press still
  reaches the frame, so one click on an inactive frame activates the frame
  and also acts as a click of the selected tab, under the
  [canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab). In the
  Browse tab, that click reaches the element under the pointer, and in
  Inspect, it selects. A move into a frame's document by Tab also makes it
  active.
- Selecting an instance, an element, or a frame also makes the frame that
  holds the selection active. In the Browse tab, Variants and a frame's label
  select a frame of a variant set, and a highlight label selects its
  component and Inspect. In Inspect, a click, a frame's label, a highlight
  label, a row of the [Layers tree](./mokly-viewer-layers.md), and a link
  that names an instance, such as a Used by link, select.
- A component or element selection stays while the Browse tab or Changes
  shows. When Inspect shows again, the frame that holds that selection
  becomes the active frame.
- In Changes, both versions of one comparison frame are active together, in
  every compare mode.
- A click on the empty canvas, Escape, a press in another frame, and a change
  between the compact and the wide layout end the active frame. An Escape that
  ends Highlight components or a pick keeps it, as it keeps the selection. An
  Escape that steps up the selection also keeps it: a step from an element,
  and a step from a nested component to the component that holds it, under
  the [element selection](./mokly-viewer-element-selection.md#escape-and-hover)
  rules. Every other Escape ends it. A move of focus out of the frame, such as
  into the right panel, keeps it.
- Every frame of the
  [compact layout](./mokly-shell-device-chrome.md#compact-layout) is active.
- The canvas draws no mark for the active frame.

Decision: only the active frame scrolls, not every frame, because a reader who
scrolls over the canvas to move it should not stop at the first frame under
the pointer. Decision: a click activates the frame and still reaches the page,
not a first click that only activates, because the reader then clicks once.
Decision: a press in the document, not a focus change, activates a frame,
because a page that cancels `mousedown` keeps focus away, and a document that
already holds focus reports no new focus. Decision: every frame of the compact
layout is active, not a tap before each scroll, because the one frame fills
the screen there. Decision: no mark, because the active frame shows itself
when it scrolls.

Decision by Cal on 2026-12-03: one active frame and these scroll rules hold in
every tab, not only for the frame that holds the selection, because the Browse
tab and Changes select no instance and their frames must still scroll. The
wheel in Inspect does not pan the canvas over every frame, as in a design tool,
because a reader must reach content below the fold to click it.

Decision of the element inspection orchestrator on 2026-12-03: an Escape that
steps up the selection keeps its frame active, and does not end it as an Escape
that clears does. A selection makes its frame active, and a step leaves the
selection in the same frame, so the wheel stays on that frame's page.

## Page Without Input

While Inspect keeps a frame's page from input under the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab), that
page takes no press, click, hover, key, wheel, swipe, or focus, also while its
frame is active. Over that frame, the wheel pans the canvas and a pinch zooms
it, as over an inactive frame. A swipe or a drag there moves nothing, because
over a frame both act on its page. A press or a click there changes nothing:
no frame becomes active, the active frame stays, and the selection stays.

Decision of the element inspection orchestrator on 2026-12-04: the wheel and a
pinch act over that frame as over an inactive frame, and a press or a click
changes nothing, because its page takes no input, and a press or a click over
it does not clear or move the selection. A press that also makes the frame
active was rejected, and so was a canvas that takes no input over the frame.

## Related Docs

- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
