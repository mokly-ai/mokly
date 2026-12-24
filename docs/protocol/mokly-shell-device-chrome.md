# Shell Canvas Frames And Compact Layout

Status: The canvas does not pan yet for a selection that a press in the open panel sheet causes but does not name, which the follow-up item for caused selections (`plans/follow-ups/sheet-pan-for-caused-selections.md`) adds. After a route between the variants of a set in the compact layout, the shown frame still keeps the desktop size 1280 × 800, until the phone variant route item (`plans/follow-ups/phone-variant-route-keeps-desktop-size.md`) measures it. After a page scroll, the pan can still measure the labels at their places from before the scroll, until the sheet pan labels item (`plans/follow-ups/sheet-pan-labels-before-page-scroll.md`) waits for them. With a long host tab label, the dock's controls spill past its end, so Fit can leave a narrow phone's screen, until the long dock label item (`plans/follow-ups/canvas-dock-long-host-label-overflows.md`) lets the label shrink. The private plan Smooth screen switch (`plans/smooth-screen-switch.md` of `mokly-ai/mokly-cloud`) builds the late frame, its status, and the entry bar and Fit before the detail arrives in Milestone 3 (`plans/smooth-screen-switch.md#milestone-3-the-section-from-the-index`), and the frames that keep their old pages between two screens in Milestone 4 (`plans/smooth-screen-switch.md#milestone-4-frames-that-stay-between-screens`). Until then, each frame starts empty at a switch.

## Canvas Frames

Every view on the canvas stands in a frame. The
[canvas stage](./mokly-shell-canvas-stage.md#section) arranges the frames.
Decision: bare frames at fixed nominal sizes, not a phone bezel and a fluid
browser window, because the canvas compares the views at their real sizes,
side by side, at one zoom.

- **Frame** — a bare rectangle at its nominal size times the zoom, with a
  hairline ring and a soft shadow, and no bezel, notch or browser bar. A
  desktop frame is 1280 × 800 CSS pixels and a mobile frame 390 × 844. The
  frame holds its document at its nominal size and scales it with the zoom.
  The document scrolls inside the frame. A component's frame holds the
  document of its own example or of a saved variant at the document's own
  size.
- **Label** — above the frame's left edge, in the mono face: the glyph of the
  frame's kind and the frame's name. A screen's frame is named by its viewport
  and its scheme, such as `Desktop · Light`. A component's frame is named by
  its saved variant and its scheme, such as `Default · Light`. The frame of a
  component's own example is named by the component's title and its scheme,
  such as `Action · Light`. A reading frame
  is named by its source file, such as `payment-terms.md`. A step frame is
  named by its step, not by its viewport and scheme: the step's number in a
  dark tag, which reads as `Step 1`, and the step's title. Where one frame
  stands for the entry, as in the compact layout, the entry's slug leads the
  name: `welcome · Mobile · Light`. The label of the frame that holds a
  selection that the canvas draws reads in the signal colour, for any kind of
  selection: the frame itself, an instance, or an element.
- **Size tag** — above the frame's right edge: the nominal width and height in
  CSS pixels, such as `1280 × 800`. The size tag reads whole CSS pixels,
  rounded, so a component's document of 147.73 × 86 reads `148 × 86`. The
  size tag stays muted when the label takes the signal colour. A frame too
  narrow on the canvas for its label and its size tag keeps the label and
  drops the size tag.
- **Reading frame** — the one frame of a page or a Markdown document, current
  or removed. It shows a document in the shell's Markdown typography, and a
  page as its one document. Its document reflows to the frame's width, so it
  has no size tag. Decision: one reading frame, not device frames, because a
  page and a document have no viewport.
- **Step frame** — the frame of one use-case step: a desktop or a mobile frame,
  for the viewport that the Frames filter chooses. The step's title in the
  label is a link, with a chevron, that opens the step's screen. The link's
  accessible name names that screen. The step's description reads muted below
  the label, and a description too long for the frame ends in an ellipsis. No
  slug leads a step frame's name, also in the compact layout.
- **Comparison** — in a comparison, each frame of a
  [compared row](./mokly-selected-comparisons.md) holds both versions as its
  compare mode draws them, and a frame whose row does not compare keeps its
  current version. In Side by side, each of the compared frame's two versions
  stands in its own frame, whose label starts with a `Before` or a `Current`
  tag. The [comparison panes](./mokly-comparison-panes.md) fix each mode. A
  screen's frame keeps its nominal size. A component's frame takes the larger
  width and the larger height of its two versions' documents, each measured
  once when both documents load, and both versions share that size. Until
  then, the frame holds the desktop size, at which each document lays out for
  its measurement. Decision: the larger width and height of the two versions,
  not the desktop width with the larger height, which gives a narrow
  component a wide frame, and not each version at its own size, which makes
  Swipe's divider cross a size edge, because one frame then fits both
  versions with one measurement.
- **Loading** — at a switch between two screens, each frame keeps its old page
  until its new page paints. A frame matches the frame of the previous screen
  with the same viewport and scheme. Every other frame starts empty: a frame
  with no match, each frame of a first page load, and each frame of a switch
  to or from a component, a use case or a document. The highlights, the markers and the selection of the old page
  clear at the switch.
- **Late frame** — a canvas frame is late when its page is not ready one
  second after the switch, or after a later load of it starts. A wait before
  the load, such as a deployment check, counts. A late frame dims the page that it shows,
  such as its old page, under the veil of a
  [dimmed frame](./mokly-shell-canvas-active-frame.md#dimmed-frames), and a
  small `Loading…` note stands in its middle, in the style of the frame's
  error note. A late frame with no earlier page shows the note alone, with no
  veil. This holds in every layout and for the active frame. While a shown
  frame is late, the stage has one status for screen readers,
  `Loading preview…`. The notes are hidden from assistive technology. A
  loading or late frame takes no input, under
  [Page Without Input](./mokly-shell-canvas-active-frame.md#page-without-input).

Decision by Cal on 2026-12-24: the frames stay between two screens, as in a
browser navigation, because a new frame for each screen is blank for the whole
load. Decision by Cal on 2026-12-24: a late frame dims under a note, so the
reader does not take the old page for the new screen. Rejected: `Loading…` in
the frame's label, which leaves the old page clear and has no room beside a
narrow mobile frame's name; a moving placeholder, which changes the frame
twice; `Loading…` in the section head, which does not say which frame is late;
and the note over a clear old page, which reads more like the new screen. The
limit is one second, because a shorter limit brings back a flash on a normal
connection. The stage has one status, because four frames would announce the
same words four times.

## Responsive Behavior

The shell has one layout breakpoint at **56.25rem (900px)** and one panel step
at **73.75rem (1180px)**:

- At or above 900px, the catalogue and the right panel float over the canvas,
  under the [canvas stage](./mokly-shell-canvas-stage.md#canvas). Below
  1180px, the floating panels narrow.
- Below 900px, the shell uses the [compact layout](#compact-layout).

`prefers-reduced-motion: reduce` disables shell transitions.

### Compact Layout

Below the layout breakpoint, the shell draws the compact layout, with one
frame at a time:

- The floating panels close. The catalogue and the right panel each open as a
  bottom sheet over the canvas, one at a time, with a grabber and a close
  control named `Close catalogue` or `Close panel`. A sheet spans the shell's
  width and opens at its compact height, or at a host tab's `sheetHeight`, and
  a host can open the panel's sheet with `showPanel` and close it with
  `hidePanel`. Its grabber expands it, and a strip of the canvas stays visible above the expanded sheet.
- An entry bar over the top of the canvas names the entry: its title tag, its
  `Component` kind tag, and its change status. A frame picker, a native select
  named `Frame`, stands at the bar's end and lists the entry's shown frames:
  for a screen, the frames of both viewports in the schemes that the Frames
  filter shows. A use case's picker lists its steps by number and title, such
  as `1 · Welcome`. The bar and its picker show at once from the catalogue
  index, and they stay after the entry's detail failed.
- The canvas shows the picked frame alone, large enough to read. The
  selection's viewport and scheme name a screen's picked frame, and a pick
  sets them. A screen opens on its frame of the selection's viewport, Mobile
  for Both, in the
  [preview scheme](./mokly-viewer-appearance.md#interface-appearance-and-frame-schemes),
  which standalone Browse takes from the last address that named a scheme
  or from the effective appearance when no address named one.
  While the Frames filter hides that scheme, the screen opens on that
  viewport's other frame, and while the screen has no frame of that viewport,
  on its first shown frame. A use case opens on its first step. A variant
  set shows the whole set until a selection picks a frame, and then shows that
  frame alone with the picker. A reading frame has no picker. It takes the
  canvas width and reflows its document instead of scaling it.
- The zoom pill is absent. A pinch zooms the canvas, and the dock's Fit refits
  the frame. A [fixed document](./mokly-shell-canvas-stage.md#fixed-document) has neither.
- Every frame is [active](./mokly-shell-canvas-active-frame.md) in every
  tab, so the wheel and a swipe scroll the shown frame's document without a
  tap first. In Inspect, a frame's page takes no input until the frame applies
  its Inspect state, under the
  [clicks by tab](./mokly-viewer-selection-canvas.md#clicks-by-tab).
- The dock floats at the bottom centre of the canvas: a group named
  `Canvas controls` with 44px targets. It holds Catalogue, which opens the
  catalogue sheet; the right panel's selected tab, Browse, Inspect, Changes,
  or a [host tab](./mokly-viewer-api.md#host-tab), which names what a tap on
  the frame does and opens the panel sheet; Fit; and, on a device with a fine
  pointer, the
  [Keyboard shortcuts](./mokly-shell-key-sheet.md#keyboard-shortcuts-button) button. The dock's Browse control
  draws an open eye. Fit shows only while the canvas holds a section, as the
  [zoom pill](./mokly-shell-canvas-stage.md#canvas) does. So after the
  selected entry's detail failed, and while a removed entry's previous version
  loads or failed, the dock holds Catalogue and the selected tab. With nothing selected, the dock holds Catalogue alone. The
  dock hides while a sheet is open. Decision: the dock names the selected tab
  alone, not each host tab, so it fits a narrow phone; the sheet lists all.
- A tap in the Browse tab acts on the page, and a tap in Inspect selects, under
  the [canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) rules.
  A phone draws no hover in any tab.
- The panel sheet holds the [right panel](./mokly-component-inspector-design.md#right-panel),
  and its tab strip switches the tab and scrolls sideways when its tabs pass
  the sheet's width. The Inspect sheet holds the Layers tree at its top and
  the details below it. The sheet has no separator. Its tree takes up to two
  fifths of the sheet's body at each sheet height, and less while its open
  rows need less, under the [Layers tree](./mokly-viewer-layers-layout.md#place-and-size)
  rules. The catalogue sheet holds the catalogue alone.
- While an instance or an element is selected, a pill above the dock names
  the selection and opens the panel sheet. The pill shows in Inspect only, and
  in each [host tab](./mokly-viewer-api.md#host-tab) that follows Inspect's
  rules, and it hides while a sheet is open.
- In the Browse tab and in Inspect, when the reader selects in the open panel
  sheet, or opens the panel sheet over a selection, the canvas pans so that
  the selection's box, its tags, and the
  [highlight labels](./mokly-component-explorer.md#highlight-components) at
  the selection's depth stand above the sheet. A selection made in an expanded
  panel sheet first lowers the sheet to its compact height.
- A selection fits when its box, its tags, and those labels fit between the
  bottom of the entry bar and 8px above the top of the panel sheet at its
  compact height. For a selection that fits, the pan moves the canvas the
  least distance that puts them there. When they already stand there, the
  canvas does not move. When the entry bar covers any of them, the canvas
  moves down until their top meets the bar's bottom.
- A selection that does not fit pans until the top of its name tag, or of a
  selected frame's label, meets the entry bar's bottom. Its lower part stays
  under the sheet, and a highlight label above that tag can pass under the bar.
- The canvas keeps its pan when the panel sheet expands or closes. A tap on
  the canvas above the open panel sheet does not pan the canvas.
- The top bar has no menu button: the dock's Catalogue opens the catalogue
  sheet, and a sheet's close control closes it.
- With Highlight components on, the frame draws its highlight also while the
  sheet that holds the switch is closed.
- The catalogue sheet holds the [search](./mokly-shell-design-search.md), so
  the top bar has none. A search key opens the sheet with the field focused,
  and Escape in the field closes the search and leaves the sheet open.

Decision: one frame with a picker, a dock and sheets, not the floating panels
over a fitted canvas, because a phone has room for one readable frame and its
controls need thumb-sized targets.

Decision by Cal on 2026-12-04: the canvas pans a selection above the panel
sheet, and a selection in an expanded sheet first lowers the sheet, because
the sheet otherwise hides the selection that the reader just made. A pan alone
was rejected, because it cannot clear an expanded sheet: in the mockups at
390 × 844, the strip above that sheet shows 44px of canvas, and the marks of a
selected Action need 75px. A canvas that stays as it is, so that the reader
closes the sheet or pans, was rejected, because the selection stays hidden
until the reader acts. A zoom that fits the selection was rejected, because
the labels hide below 60% zoom, and a lower sheet was rejected, because it
fails on shorter phones and takes room from every sheet.

Decision of the element inspection orchestrator on 2026-12-04: the pan covers
the open panel sheet in the Browse tab and in Inspect, because a frame that
the reader chooses in the Browse tab's Variants can stand under that sheet
too, and the sheet then hides it as it hides a selection in Inspect. The
Inspect sheet alone was rejected, because it would leave such a selection
under the sheet.

Decision of the element inspection orchestrator on 2026-12-04: for a
selection that fits, the pan is the least that puts it 8px or more above the
sheet, because a least pan keeps the most of the canvas where the reader saw
it, and the gap keeps the size tag off the sheet's edge. For such a selection,
a place centred between the entry bar and the sheet, or just below the bar,
was rejected, because both places move the canvas further for no gain in view.
The canvas keeps its pan when the sheet expands or closes, because no other
rule moves the canvas then. A canvas that returns to rest when the sheet
closes was rejected, because no requirement asks for that move. A tap on the
canvas does not pan, because a tap selects a point that the reader sees, so
the sheet hides no selection that the reader just made. A pan for every
selection while the sheet is open was rejected, because it moves the canvas
under the finger.

Decision by Cal on 2026-12-05: a selection that does not fit pans its name
tag, or its frame's label, to the entry bar, because its start and its name
then stay in view at every phone height, wherever it stood. Rejected: a box
centred between the bar and the sheet, a zoom down to 60%, the least
distance, the marks' bottom at the sheet, and an entry bar that hides.

## Related Docs

- [Shell design contract](./mokly-shell-design.md)
- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Shell preview scheme](./mokly-shell-preview-scheme.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Viewer appearance](./mokly-viewer-appearance.md)
- [Viewer semantic palette](./mokly-viewer-palette.md)
