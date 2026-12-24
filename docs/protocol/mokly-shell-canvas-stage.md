# Shell Canvas Stage

Status: Outside Inspect, a pinch over a failed, an outdated, or an ended frame still zooms the page, and the wheel over such an inactive frame scrolls its page, until the failed-frame pinch item (`plans/follow-ups/pinch-over-failed-frame-zooms-page.md`) decides which frames take that input. In every tab, a pinch over a frame whose page reloads itself still zooms the page until the new page's load, and the wheel over it scrolls the page while it is inactive, until the reloaded page item (`plans/follow-ups/reloaded-pages-lack-inspect-until-load.md`) closes that window. A two-finger touch pinch over a frame on Android and on touch-screen Windows still zooms the page, until the touch pinch item (`plans/follow-ups/canvas-touch-pinch-over-frames.md`) forwards it. While the selected entry's detail loads, the canvas still holds `Loading preview…` in place of the section, until the private plan Smooth screen switch (`plans/smooth-screen-switch.md` of `mokly-ai/mokly-cloud`) draws the section from the index in Milestone 3 (`plans/smooth-screen-switch.md#milestone-3-the-section-from-the-index`).

This continues the [shell design contract](./mokly-shell-design.md#layout). It
fixes the canvas below the top bar: the panels that float over it, the selected
entry's section with its frames, a use case's section, the Frames filter, and
pan, zoom and Fit. The
[canvas frames contract](./mokly-shell-device-chrome.md) fixes each frame,
the preview scheme, and the compact layout below the layout breakpoint. The
[active frame contract](./mokly-shell-canvas-active-frame.md) fixes the one
frame that scrolls its document with the wheel.

## Canvas

- The canvas fills the window below the top bar, full bleed, under the floating
  panels. It draws a grid of small dots at a 24px pitch, in the palette's dot
  colour on its background colour. The grid moves with the canvas when it pans.
- The catalogue floats at the left edge and the right panel at the right edge,
  each 8px from the canvas's top, bottom and outer edges, with a 12px radius, a
  hairline and a soft shadow. The catalogue starts at 252px and the right
  panel at 312px. Below 73.75rem (1180px), they start at 224px and 284px.
  The reader can resize the catalogue under the
  [navigation design](./mokly-shell-design-navigation.md) and the
  [right panel](#right-panel-width) under the rules below.
- The right panel shows only while an entry is selected. With nothing selected,
  the canvas holds the home guidance of the
  [shell design](./mokly-shell-design.md#layout) and no section.
- The stage is the part of the canvas between the floating panels and above
  the zoom pill. Fit and centring use the stage. Panning can move a frame under
  a panel.
- While the canvas holds a section that is not
  [fixed](#fixed-document), the zoom pill floats at the bottom centre
  of the stage, 12px above the canvas's bottom edge. It is a group named
  `Zoom` that holds Zoom out, the zoom as a whole percentage, Zoom in, and
  Fit. While the canvas holds no section, such as with nothing selected or
  after the selected entry's detail failed, it has no zoom pill.
  Decision: the zoom controls show only while the canvas holds a section, not
  whenever an entry is selected and not as a disabled pill, because they act
  only on a section, and a control that does nothing adds noise. The [canvas commands](./mokly-shell-key-commands.md#canvas) give the zoom level's action and the canvas shortcuts.
- The panels, the zoom pill, the section head, and the frames' labels and size
  tags keep their size at every zoom.

Decision: the full canvas with pan and zoom, not a restyled one-frame stage or
a fitted view without zoom, because a reader compares every viewport and scheme
of a screen at once, as frames in a design file.

### Right Panel Width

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

## Section

The selected entry stands on the canvas as one section.

- A component's section is a dashed outline with no fill. Every other section
  is a box with a 16px radius, a faint fill and a hairline ring.
- The section's head, at its top left, names the entry: its title in a dark
  tag, a `Component` kind tag for a component, a monospace path chip with the
  entry's path as written and no `#` prefix, and its change status. The path
  chip copies the path without navigating. It uses the standard pointer cursor
  and moves down 1px with an inset shadow while pressed.
- A screen opens as its frames at one zoom: Desktop beside Mobile, and the
  Light row above the Dark row. A screen without a dark view has the Light row
  alone. The [canvas frames](./mokly-shell-device-chrome.md#canvas-frames) give
  each frame's size and label.
- A component opens as its variant set. The set starts with a row for the
  component's own example, which shows the component with its own props. One
  row for each saved variant follows, in the variants' order. Each row has its
  Light frame beside its Dark frame. A component without saved variants has
  its own example's row alone.
- A page or a Markdown document opens as one reading frame. A Markdown
  document is [fixed](#fixed-document).
- A use case opens as one row of step frames, as [Use Case](#use-case) gives.
- A removed screen, page or document opens as the section of its previous
  version, under the
  [removed previews](./mokly-removed-previews.md#behavior) contract.
- When a current entry opens, its section shows at once from the catalogue
  index: the head, the frames at their sizes with their labels, and the zoom
  pill. Its frames load beside the entry's detail, not after it. The
  [canvas frames](./mokly-shell-device-chrome.md#canvas-frames) give what a
  frame shows while it loads.
- After the selected entry's detail failed, the canvas holds that failure with
  Try again in place of the section.

Decision by Cal on 2026-12-24: the section comes from the index at once, and
its frames load beside the detail, because a frame's address needs only the
entry's path, viewport and scheme. A stage that keeps the whole old screen
until the detail arrives was rejected: the click feels slower, and the frames
still start blank.

## Frames Filter

The Frames filter sits in the Frames section of the
[Browse tab](./mokly-component-inspector-design.md#browse). It turns the frames
of each viewport and each scheme on and off. It replaces the viewport choice.
Decision: one filter of the shown frames, not a viewport dropdown with a scheme
control, because the canvas shows every frame at once and the reader hides only
the frames that they do not compare.

- The viewport toggles show the selection's `viewport`, whatever sets it: Both
  turns both toggles on, and Mobile or Desktop turns that toggle on alone.
- A change of a viewport toggle sets `viewport` to the viewport that stays on,
  or to Both while both are on, as one selection change. A controlled host
  receives it as a proposal, and the standalone shell writes it to its
  [address](./mokly-viewer-shell-state.md#shell-tree-and-state).
- The scheme toggles are view state of the shell, apart from the selection, as
  the zoom is. In-shell navigation keeps them, and a full page load turns both
  on.
- Each axis keeps one toggle on, so its last shown toggle does not turn off.
- In the [compact layout](./mokly-shell-device-chrome.md#compact-layout), the
  selection's viewport names the picked frame, with Both read as Mobile. So
  the viewport toggles there choose the picked frame's viewport, and the frame
  picker lists the frames of both viewports.

Decision: the viewport toggles are part of the public selection, not local
view state, so an address, a Share link and a host selection keep the shown
viewport. The scheme toggles stay local, because `colorScheme` keeps its
meaning, the preview scheme.

- A frame that the filter turns off leaves the canvas, and the stage refits
  around the frames that stay.
- A screen's section keeps one row for each shown scheme, Light above Dark.
  With one viewport turned off, the frames of the other viewport form one
  column.
- A variant set has no viewport toggles, because its frames have no viewport.
- A use case's filter chooses one viewport and one scheme, as
  [Use Case](#use-case) gives.
- A screen without a dark view disables the Dark toggle, which reads
  `Light only`.
- The filter holds the Highlight components switch. With the switch on, every
  shown frame draws the highlight of its view's registered instances. The
  switch keeps one state in every tab, and
  [Highlight components](./mokly-component-explorer.md#highlight-components)
  gives what the highlight does in each tab.
- A toggle that hides a changed view carries the change dot: a 6px accent dot
  in its top-right corner, ringed 1.5px in the surface colour. The toggle names
  a visually hidden `Other viewport changed` or `Other theme changed` through
  `aria-describedby`. The dot stays distinct from selection and draws no rail.

## Pan, Zoom And Fit

- An entry opens fitted, unless it keeps the view of the entry before it, as
  below. Fit chooses the largest zoom, up to 100%, at which every shown frame
  and its label fit the stage, and it centres the section.
- A drag on the canvas around the frames pans it. The wheel and a two-finger
  trackpad scroll over the canvas pan it too. On a touch screen, one finger
  pans.
- Over the [active frame](./mokly-shell-canvas-active-frame.md), the wheel
  and a swipe scroll that frame's document. They do not pan the canvas, also
  at either end of the document. Over any other frame, the wheel pans the
  canvas, as over the empty canvas, and a touch swipe scrolls the frame's
  document. The [active frame contract](./mokly-shell-canvas-active-frame.md)
  gives the swipes across frames and the frames whose page takes no input.
- ⌘ or Ctrl with the wheel, a trackpad pinch, and a two-finger pinch on a touch
  screen zoom the canvas about the pointer or the pinch, over every frame,
  also over a frame whose
  [page takes no input](./mokly-shell-canvas-active-frame.md#page-without-input),
  such as one that still loads. The browser does not zoom the page for this
  input.
- While the canvas shows, ⌘ or Ctrl with the wheel and a trackpad pinch over
  the rest of the shell, such as a panel or the top bar, zoom the canvas about
  the stage's centre. The browser does not zoom the page for this input. An
  embedded shell takes only the input over its own root. A two-finger pinch
  on a touch screen over the rest of the shell keeps the page's zoom.
- The pill's Zoom in and Zoom out, and the keys `+` (or `=`) and `-`, step the
  zoom about the stage's centre. Shift+0 shows 100%. Shift+1 and the pill's
  Fit refit the stage. These keys act while focus is not in a text field, and
  not while ⌘, Ctrl or Alt is held.
- Opening another entry fits it, unless its section has the same layout as
  the section that the reader panned or zoomed: the same frame sizes in the
  same rows and columns. That entry keeps the zoom and the position, also
  when it loads first. This holds for every way that opens an entry, such as
  a link in a frame, the catalogue, and Back. A component's frames take their
  sizes from their documents after they load, so another component opens
  fitted.
- Changing the Frames filter refits the stage, also when the frames keep
  their layout. While Fit placed the view, the stage refits when it or its
  frames change size. After a pan or a zoom of the reader, or a move of the
  shell such as the phone's pan above the panel sheet, the stage keeps its
  view until the next Fit. A shell's move leaves a reader's view the reader's.
- The zoom scales each frame with its document. A frame's document lays out at
  the frame's nominal size at every zoom.

Decision: the zoom input over the shell's chrome zooms the canvas, not the
page, because a page zoom only enlarges the chrome and never helps a reader of
the canvas. The browser's zoom keys still zoom the page.

Decision: an entry of the same layout keeps the view, not Fit, because a
reader who follows a link between screens of a mockup expects each frame to
stay in its place. An entry of another layout fits, because the old view
would not place its frames.

## Fixed Document

The section of a Markdown document, current or removed, is fixed: it does not
pan or zoom, in the wide and the compact layout. A page keeps the canvas's pan
and zoom.

- Fit places the section, also when the stage changes size. There is no zoom
  pill, and the wide section takes the pill's room, so its box stands in line
  with the top and bottom edges of the floating panels. The text wraps to the
  frame's width and keeps its size while the stage has room for it.
- The wheel over the canvas or the frame scrolls the document vertically,
  without a press first, once the frame has loaded. The frame is always
  [active](./mokly-shell-canvas-active-frame.md#which-frame-is-active).
- A drag, a pinch, ⌘ or Ctrl with the wheel, and the zoom keys move nothing.
  The browser zooms the page only where it does on a canvas that zooms.
- Beside a cross-origin document, the wheel needs a probe with
  [`scroll-by`](./mokly-frame-probe-wire-v9.md#scroll-by). With an older probe,
  only the wheel over the frame scrolls it.

Decision by Cal on 2026-12-22: a Markdown document is fixed in its frame, and
the wheel always scrolls it, because a reader reads one document and compares
no frames. A document panel without the frame and an edge-to-edge document were
rejected.

## Use Case

A use case opens as one section of its steps, which pans, zooms and fits as a
screen's section does. The [use case contract](./mokly-shell-canvas-use-case.md)
defines that section.

## Related Docs

- [Shell design contract](./mokly-shell-design.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
- [Shell navigation design](./mokly-shell-design-navigation.md)
- [Shell canvas use case](./mokly-shell-canvas-use-case.md)
- [Shell canvas active frame](./mokly-shell-canvas-active-frame.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Comparison panes](./mokly-comparison-panes.md)
- [Removed content previews](./mokly-removed-previews.md)
- [Canvas design inventory](./mokly-shell-canvas-inventory.md)
