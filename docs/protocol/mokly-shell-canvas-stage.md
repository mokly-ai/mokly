# Shell Canvas Stage

Status: The Browse tab, the Layers tree, and the element selection are not built yet. [Milestone 18 of the element inspection plan](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the Browse tab with the Frames filter, where Variants, a frame's label, and a highlight label make a frame active. It also keeps a frame's page from input in Inspect until the frame applies its Inspect state, and it adds the rules for the wheel, a pinch, a press, and a click over that frame meanwhile. [Milestone 19](../../plans/element-inspection.md#milestone-19-the-layers-tree) adds the Layers rows that make their frame active. [Milestone 8](../../plans/element-inspection.md#milestone-8-element-selection-ui) adds the element selection and keeps the frame active after an Escape that steps up the selection.

This continues the [shell design contract](./mokly-shell-design.md#layout). It
fixes the canvas below the top bar: the panels that float over it, the selected
entry's section with its frames, a use case's section, the Frames filter, and
pan, zoom and Fit. The
[canvas frames contract](./mokly-shell-device-chrome.md) fixes each frame,
the preview scheme, and the compact layout below the layout breakpoint.

## Canvas

- The canvas fills the window below the top bar, full bleed, under the floating
  panels. It draws a grid of small dots at a 24px pitch, in the palette's dot
  colour on its background colour. The grid moves with the canvas when it pans.
- The catalogue floats at the left edge and the right panel at the right edge,
  each 8px from the canvas's top, bottom and outer edges, with a 12px radius, a
  hairline and a soft shadow. The catalogue is 252px wide and the right panel
  312px. While the shell is narrower than 73.75rem (1180px), they are 224px and
  284px wide. The [navigation design](./mokly-shell-design-navigation.md) lets
  the reader resize the catalogue.
- The right panel shows only while an entry is selected. With nothing selected,
  the canvas holds the home guidance of the
  [shell design](./mokly-shell-design.md#layout) and no section.
- The stage is the part of the canvas between the floating panels and above
  the zoom pill. Fit and centring use the stage. Panning can move a frame under
  a panel.
- While the canvas holds a section, the zoom pill floats at the bottom centre
  of the stage, 12px above the canvas's bottom edge. It is a group named
  `Zoom` that holds Zoom out, the zoom as a whole percentage, Zoom in, and
  Fit. While the canvas holds no section, such as with nothing selected or
  while the selected entry's preview loads or failed, it has no zoom pill.
  Decision: the zoom controls show only while the canvas holds a section, not
  whenever an entry is selected and not as a disabled pill, because they act
  only on a section, and a control that does nothing adds noise.
- The panels, the zoom pill, the section head, and the frames' labels and size
  tags keep their size at every zoom.

Decision: the full canvas with pan and zoom, not a restyled one-frame stage or
a fitted view without zoom, because a reader compares every viewport and scheme
of a screen at once, as frames in a design file.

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
- A page or a Markdown document opens as one reading frame.
- A use case opens as one row of step frames, as [Use Case](#use-case) gives.
- A removed screen, page or document opens as the section of its previous
  version, under the
  [removed previews](./mokly-removed-previews.md#behavior) contract.
- While the selected entry's preview loads, or after it failed, the canvas
  holds that state in place of the section.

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
  [address](./mokly-viewer-selection.md#shell-tree-and-state).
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
- Over the [active frame](#active-frame), the wheel and a swipe scroll that
  frame's document. They do not pan the canvas, also at either end of the
  document. Over any other frame, the wheel pans the canvas, as it does over
  the empty canvas, and a touch swipe scrolls the frame's document. These rules
  hold over a frame whose page takes input, and [Active Frame](#active-frame)
  gives the input over a frame whose page takes none.
- ⌘ or Ctrl with the wheel, a trackpad pinch, and a two-finger pinch on a touch
  screen zoom the canvas about the pointer or the pinch, over every frame.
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
  their layout. While the stage stays fitted, it refits when the stage changes
  size. After the reader pans or zooms, the stage keeps its zoom and its
  position until the next Fit.
- The zoom scales each frame with its document. A frame's document lays out at
  the frame's nominal size at every zoom.

Decision: the zoom input over the shell's chrome zooms the canvas, not the
page, because a page zoom only enlarges the chrome and never helps a reader of
the canvas. The browser's zoom keys still zoom the page.

Decision: an entry of the same layout keeps the view, not Fit, because a
reader who follows a link between screens of a mockup expects each frame to
stay in its place. An entry of another layout fits, because the old view
would not place its frames.

## Active Frame

At most one frame of the canvas is active. Only the active frame scrolls its
document with the wheel. Every frame still takes clicks, hover and keys. These
rules hold in every tab of the
[right panel](./mokly-component-inspector-design.md#right-panel): the Browse
tab, Inspect, and Changes.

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

## Use Case

A use case opens as one section of its steps, which pans, zooms and fits as a
screen's section does. The [use case contract](./mokly-shell-canvas-use-case.md)
defines that section.

## Related Docs

- [Shell design contract](./mokly-shell-design.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
- [Shell navigation design](./mokly-shell-design-navigation.md)
- [Shell canvas use case](./mokly-shell-canvas-use-case.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Comparison panes](./mokly-comparison-panes.md)
- [Removed content previews](./mokly-removed-previews.md)
- [Canvas design inventory](./mokly-shell-canvas-inventory.md)
