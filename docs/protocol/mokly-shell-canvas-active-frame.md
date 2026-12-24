# Shell Canvas Active Frame

Status: A pinch that follows a one-finger swipe over a held frame still pans and zooms the canvas by a wrong amount, until the held frame press item (`plans/follow-ups/held-frame-press-escapes-canvas-rules.md`) starts the pinch from the swipe's last point. A frame that holds a note in place of its page, such as a compared frame whose comparison failed, does not dim yet, until the note frames item (`plans/follow-ups/canvas-note-frames-skip-dimming.md`) dims it. A press or a move of focus by Tab into a failed, an outdated, or an ended frame outside Inspect does not make the frame active, until the failed-frame pinch item (`plans/follow-ups/pinch-over-failed-frame-zooms-page.md`) decides which frames take input. A press or a move of focus in a page that reloads itself does not make its frame active before the new page's load, until the reloaded page item (`plans/follow-ups/reloaded-pages-lack-inspect-until-load.md`) closes that window. A late frame does not dim yet, until the private plan Smooth screen switch (`plans/smooth-screen-switch.md` of `mokly-ai/mokly-cloud`) draws the late frame in Milestone 3 (`plans/smooth-screen-switch.md#milestone-3-the-section-from-the-index`).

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
  The frame of a [fixed document](./mokly-shell-canvas-stage.md#fixed-document)
  is active in both layouts.
- While one frame is active, every other frame of the canvas dims, as
  [Dimmed Frames](#dimmed-frames) says.

Decision: only the active frame scrolls, not every frame, because a reader who
scrolls over the canvas to move it should not stop at the first frame under
the pointer. Decision: a click activates the frame and still reaches the page,
not a first click that only activates, because the reader then clicks once.
Decision: a press in the document, not a focus change, activates a frame,
because a page that cancels `mousedown` keeps focus away, and a document that
already holds focus reports no new focus. Decision: every frame of the compact
layout is active, not a tap before each scroll, because the one frame fills
the screen there.

Decision by Cal on 2026-12-03: one active frame and these scroll rules hold in
every tab, not only for the frame that holds the selection, because the Browse
tab and Changes select no instance and their frames must still scroll. The
wheel in Inspect does not pan the canvas over every frame, as in a design tool,
because a reader must reach content below the fold to click it.

Decision of the element inspection orchestrator on 2026-12-03: an Escape that
steps up the selection keeps its frame active, and does not end it as an Escape
that clears does. A selection makes its frame active, and a step leaves the
selection in the same frame, so the wheel stays on that frame's page.

## Swipes Across Frames

A trackpad swipe that pans the canvas reaches its end, also when the canvas
moves a frame out from under a still pointer.

- While the wheel or a pinch moves the canvas, the pages of the frames that
  are not active take no pointer input. A new swipe or wheel over one of
  them then pans the canvas, as over the empty canvas. The active frame keeps
  its input, so its page still scrolls, and so does every frame of the
  compact layout.
- The pages take input again at the first move of the pointer, or at the
  release of a press. A press on such a frame while its page takes no input
  changes nothing: no frame becomes active, the active frame stays, and the
  selection stays. The next press reaches the page.
- A swipe that starts over a frame's page, after the pointer moved there,
  still goes to that page. In a browser that runs the page in its own
  process, such as Chromium for a catalogue on another site, the rest of that
  swipe stops when the frame leaves the pointer.

Decision: the pages take no pointer input after each wheel until the pointer
moves, because such a browser sends every event of a swipe, its momentum
too, to the page under the pointer at the swipe's start, and drops them once
the frame leaves the pointer. A timeout that gives the pages input again was
rejected: a reader who pauses between swipes would meet the stop again.

## Page Without Input

While the viewer keeps a frame's page from input under the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab), in
Inspect or while the frame loads, that page takes no press, click, hover, key,
wheel, swipe, or focus, also while its frame is active. Over that frame, the
wheel pans the canvas and a pinch zooms it, as over an inactive frame. Over a
[fixed document](./mokly-shell-canvas-stage.md#fixed-document), the wheel
scrolls the document once it has loaded, and a pinch does nothing. A swipe
or a drag there moves nothing, because over a frame both act on its page. A
press or a click there changes nothing: no frame becomes active, the active
frame stays, and the selection stays.

Decision of the element inspection orchestrator on 2026-12-04: the wheel and a
pinch act over that frame as over an inactive frame, and a press or a click
changes nothing, because its page takes no input, and a press or a click over
it does not clear or move the selection. A press that also makes the frame
active was rejected, and so was a canvas that takes no input over the frame.

## Dimmed Frames

While one frame of the canvas is active, every other frame of the canvas
dims, in every tab. The active frame stays clear unless it is late.

- A [late frame](./mokly-shell-device-chrome.md#canvas-frames) dims in every
  layout, also while it is active and while no frame is active. A late frame
  with no earlier page shows its note with no dim.
- Apart from a late frame, nothing dims while no frame is active, and nothing
  dims in the compact layout, where every frame is active.
- Nothing dims while the active frame is hidden, such as by the Frames filter
  or as a live frame while Changes compares. The frame stays active.
- In Changes, both versions of the active comparison frame stay clear.
- Apart from a late frame, the dimming follows the active frame only. This
  also applies while a frame's page takes no input under
  [Page Without Input](#page-without-input).
  The frame stays clear while it is active and dims when another frame is active.
- The document of a dimmed frame fades toward the canvas background. A dark
  frame still reads as dark, and a light frame still reads as light.
- The label of a dimmed frame stays clear, and so does a use case step's
  description. The entry bar and the section head do not dim.
- The marks over a frame do not dim: the canvas selection, the hover outline,
  and the Swipe divider.
- The dimming changes no input. A dimmed frame takes input as
  [Which Frame Is Active](#which-frame-is-active) and
  [Page Without Input](#page-without-input) say.
- A pointer over a dimmed frame does not change the dimming.
- The dimming fades in and out. Under reduced motion it changes at once.

Decision by Cal on 2026-12-10: every frame that is not active dims, so that
the active frame stands out. A mark on the active frame was rejected: a ring
around it, a tag in its label, a status chip that names it, a ring with a
one-time hint, a scroll toggle in each label, and a scroll track beside each
frame. A dimmed frame shows changed colours while another frame is active.

Decision by Cal on 2026-12-24: a late frame dims too, also while it is active
and in the compact layout, so that the reader does not take its old page for
the new screen. This narrows the decision of 2026-12-10, under which only a
frame that is not active dims. A `Loading…` note over a clear old page was
rejected, because the old page then reads more like the new screen.

Decision: the dimming holds in every tab, because one active frame holds in
every tab. In Inspect, a selection makes its frame active, so the frames
other than the selected one stay dim while a selection shows.

Decision: the label of a dimmed frame stays clear, because a fade takes its
text and its focus ring below the contrast floors of
[Palette And Ownership](./mokly-viewer-appearance.md#palette-and-ownership).
A label at half opacity and a label that fades to a weaker colour were
rejected: in Light, the label's muted colour rests close to the text floor, so
no visible fade keeps it readable.

Decision: a pointer over a dimmed frame does not lift the dimming, because
the pointer crosses frames all the time while the reader pans.

## Related Docs

- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
