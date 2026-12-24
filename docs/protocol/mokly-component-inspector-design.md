# Component Inspector Design

Status: A new selection can miss its scroll of the details to Selection: on a phone while the panel sheet is closed, which the follow-up item for a hidden scroller (`plans/follow-ups/hidden-scroller-loses-reveal.md`) fixes, and after a restored selection, which the follow-up item for a skipped reveal (`plans/follow-ups/inspect-reveal-skipped-after-restore.md`) fixes. The tab strip can scroll farther than needed after an arrow key, miss a resize that comes with a change of its tabs, miss a change of its tabs alone, fade the wrong edge in a right-to-left host, and leave a long selected label under a fade, which the follow-up item for the strip's reveal (`plans/follow-ups/panel-strip-reveal-misses-cases.md`) fixes. While a host holds the selected tab through `panelTab`, a second arrow key does not move past the next tab, which the follow-up item for the strip's arrow keys (`plans/follow-ups/panel-strip-arrow-keys.md`) fixes. A saved view shows no line where an element's holding component is used, until the use line item (`plans/follow-ups/saved-views-lose-component-use-line.md`) restores it.

## Right Panel

Every entry shares one inspector: the right panel, which floats over the
canvas while an entry is selected. The
[canvas stage](./mokly-shell-canvas-stage.md#canvas) owns its placement and
its size, and the [compact layout](./mokly-shell-device-chrome.md#compact-layout)
owns its bottom sheet. Its head is a strip of text tabs: Browse, then Inspect
where the entry has it, and last the [host
tabs](./mokly-viewer-api.md#host-tab) that a host adds, in the host's order.
Every entry has the Browse tab. An entry whose Inspect would hold nothing has
no Inspect tab: a page, a Markdown document, a use case, and a removed screen's
previous version. Its panel shows the Browse tab.

The selected tab sets what a click on the canvas does, under the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) contract:
the Browse tab acts on the page, or compares in a compare mode other than
Current, and Inspect selects. It also sets what the panel shows. Decision by
Cal on 2026-12-03: the tabs are the switch between these modes, not a control
on the canvas or in the dock, because one control for the mode and the panel
leaves no state in which the canvas and the panel disagree. Decision by Cal on
2026-12-24: the comparison is a compact [section of the Browse
tab](./mokly-changes-controls.md#changes-section), which shows only where an
entry has something to compare or to name. A tab of its own was rejected,
because it repeats the entry that the Browse tab shows and exists also for
entries without anything to compare. The full content of such a tab in the
Browse tab, and a bar of the compare modes on the canvas, were rejected too.
Decision by Cal on 2026-12-03: the first tab is labelled Browse,
not View or Preview, because a view and a preview already name a rendered
document and a frame's document. Browse also names the whole shell in these
pages, so they say "the Browse tab" for the tab.

The selected tab is ink at weight 600 over a 2px signal rule on the head's
hairline. Every label keeps the width of its bold form, so a change of tab
moves nothing. The strip is a tab list: ArrowLeft and ArrowRight move between
the tabs and wrap, and Home and End move to the first and the last tab.

When the tabs pass the strip's width, as two host tabs can at each panel
width and in the phone's panel sheet, the strip scrolls sideways with no
scroll bar, under a swipe, a sideways wheel or a trackpad. No tab shrinks,
wraps or moves to a menu. An edge past which tabs stand fades out over 24px.
When the selected tab changes, by the reader, a key or `panelTab`, and when
the panel opens or changes its width, the strip scrolls the least distance
that shows the selected tab whole, clear of the fade. It does the same after a
change of its tabs that moves or cuts a selected tab that showed whole, while
a reader's scroll that hides that tab holds until the next selection. For a
selected tab wider than the room between the fades, the strip does not scroll
while its label shows clear, and else it centres the label; the fades stay
24px. Decision: the strip scrolls, not a More menu, shortened labels or a
second row, so that every tab keeps its whole label and one press, and the
head keeps its height.

A full page load selects the Browse tab, or Inspect when its route names an
instance, such as the route of a Used by link. In-shell navigation selects
Inspect when the destination's route names an instance. A load or a navigation
that honours a comparison intent of the [Changes screen
controls](./mokly-changes-controls.md#screen-controls) selects the Browse tab,
in Side by side. Otherwise navigation keeps the selected tab when the
destination has it. When the destination does not have the kept tab, navigation
selects the Browse tab.

- Decision by Cal on 2026-12-03: a full page load opens the Browse tab, not
  Inspect, a remembered tab, or a tab for each entry kind, because a reader
  first sees what the entry is and uses the page. A Used by link still opens
  Inspect. No address query sets the first tab. A host names the tab
  through `panelTab` under the [host tab](./mokly-viewer-api.md#host-tab)
  rules, by decision 2800 A.
- Decision: an honoured comparison intent selects the Browse tab, not Inspect
  or the kept tab, because the link exists to show the comparison, and only
  the Browse tab shows it.
- Decision of the element inspection orchestrator on 2026-12-03: navigation to
  a destination without the kept tab selects the Browse tab, because every
  entry has it and a full page load opens it first.

The panel's body scrolls inside the panel while the tab strip stays in place.
Inspect splits its body between the Layers tree and the details, as
[Inspect](#inspect) says. In the compact layout the panel is a bottom sheet
with the same tabs. The dock names the selected tab and opens the sheet, and
the sheet's strip switches the tab. The panel stays available on a removed
screen, which has no compare modes.

## Browse

The Browse tab shows the entry. It holds these sections in this order, each
when the entry has it:

1. The head: the entry's title, a Component tag on a component, its change
   status, its description, and the Details rows that the
   [shell design](./mokly-shell-design.md#layout) lists, with its path and its
   source first. The folder segments of the path are the entry's breadcrumbs.
2. [Changes](./mokly-changes-controls.md#changes-section): the compare modes
   and the comparison details of an entry that has something to compare, or
   the changes that a page or a use case can name.
3. Variants: a radio list that names the entry itself first and then its saved
   variants, with their count. Each changed row carries the
   [changed mark](./mokly-variant-navigation.md#navigation-rows), because the
   catalogue tree lists no variants.
4. Frames: the count of the shown frames, the [Frames
   filter](./mokly-shell-canvas-stage.md#frames-filter), and the
   [Highlight components](./mokly-component-explorer.md#highlight-components)
   switch.
5. [Used by](./mokly-component-inspector-sections.md#used-by): what uses the
   entry, and, for a changed component, the screens and components that its
   change affects.

The Browse tab's head shows the title, the change status and the Details rows
that the catalogue index gives at once. The description comes with the routed
entry's [detail](./mokly-entry-details.md#entries-and-views). While the detail
loads, one line stands where the description goes: `Loading description…`. After
the detail failed to load, the line reads `Description couldn’t be loaded.`,
with an action that loads the route's details again. A description of more than
three lines shows its first three, which fade out, and a down arrow, Show more,
shows the rest. The arrow then points up, as Show less, and folds the text
again.

A document's Browse tab holds its head alone, and a use case's Browse tab has
no Used by.

On a screen, the list checks the shown variant, and choosing a variant opens
that variant. A component opens as its variant set. A saved variant's row opens
that variant's own page, which selects its Light frame. The component's own
example shares the set's page, so its row selects its own Light frame in
place on the wide canvas. In the compact layout, which shows one frame at a
time, it opens the set's page. The list checks the variant of the selected
frame.

## Inspect

Inspect shows the layers of the page and the selection. It holds these parts
in this order:

1. The [Layers tree](./mokly-viewer-layers.md) of the frames that the canvas
   shows, at the top of Inspect, in its own scroll region.
2. Selection: the selected frame, instance, or element, with its Detail and
   Props tabs, as [Selection](#selection) describes it.

Selection takes all the height below the tree. A separator that the reader
drags splits Inspect's height between the tree and Selection, as the
[Layers tree layout](./mokly-viewer-layers-layout.md#place-and-size) says.
Selection scrolls apart from the tree, and a new selection scrolls it to its
start. In Inspect, the section head on the canvas and the compact entry bar
still name the entry.

## Selection

While nothing is selected, the Selection section reads
`Click an element on a frame, or select a row in Layers.` It has no tabs.

With a selection, a strip stands at the top of the section, directly under the
separator, and stays in place while the section scrolls. It holds two icon tabs
at its left, and the label of the frame that holds the selection, such as
`Desktop · Light`, at its right end. A chip below the strip names the selection:

- Detail, an info glyph, shows the facts of the selection: its size, its box
  model, and its source.
- Props, a sliders glyph, shows its
  [props](./mokly-component-inspector-sections.md#props-tab). It is off for an
  element, and Detail then shows.

The strip is 36px high, and 44px in the compact layout. The selected tab has an
ink glyph over the 2px signal rule of the panel's tabs, and a tab that is off
is dim. Each tab has its label as its accessible name and its tooltip. The tabs
are a tab list with the keys of the [right panel](#right-panel)'s strip, which
pass a tab that is off. Detail is the first tab, and the tab that the reader
chooses stays from one selection to the next. Decision by Cal on 2026-12-23:
the tabs stand in a strip under the separator, at the left, with the frame's
label at the right.

Whenever the [head of the Layers tree](./mokly-viewer-layers.md#head) shows
the line `Loading element details…`, the section shows the same line: below
the chip of a selected instance or frame, and above the hint with nothing
selected. Both lines then describe the current frame of the tree. The line is a
plain note, not a status, so that a screen reader announces the loading once,
from the head of the Layers tree.

Decision of the element inspection orchestrator on 2026-12-04: the line shows
in every state of the section, not only with an instance selected or with
nothing selected, because one place and one condition serve every state. A
reader whose click selected nothing reads the reason there first, and a click
outside every component waits for the list of layers also while a frame is
selected.

The section shows no path, no children, and no Elements row. The
[Layers tree](./mokly-viewer-layers.md#open-rows) directly above it opens the
selection's path and its own row, so the tree shows where the selection sits
and what it holds. Decision of the element inspection orchestrator on
2026-12-03: the section shows no path and no children, because a path in the
section would repeat the tree's open rows in the same panel, also in the
Inspect sheet of a phone.

With an instance selected, the chip names the instance's component and opens
the component's page. Detail shows the instance's size, its box model, and its
component's source file. The box model draws the padding of each side around the
content size, as one image whose accessible name gives the same numbers in
words. An instance without a box model shows its size alone. The
[canvas selection presentation](./mokly-viewer-selection-presentation.md#sizes)
defines the sizes. On a frame whose element details are not available, a line
below the chip reads `Element details aren’t available for this frame.`

With an element selected, the chip names the element's
[holding component](./mokly-viewer-element-selection.md#terms), or the entry
when the element belongs to the entry. The chip of a holding component names
the component and its instance id, such as `Action · primary`, and selects that
instance. For slot content, the chip names the holding component too, such as
the Toolbar for the paragraph that Welcome passes into the Toolbar's slot.
Detail shows the element's tag, its `id` and its classes when it has them, its
size and its box model, and its source.

The source of an element is the line where its holding component is used,
after the component's name, such as
`Action at src/components/toolbar/toolbar.mokly.tsx:27`. This holds for an
element that a React render made, for slot content, and for an element that an
HTML screen or an HTML component template wrote. An element that belongs to
the entry shows the entry's source file without a line.

Decision by Cal on 2026-12-11: no element shows its own source line, because
only elements that an HTML file wrote have one, and each way to carry it
without element maps adds data to every page or family file.

With a frame selected, the chip names the page, or the component of a variant
set, and opens nothing. Detail shows the frame's size, a Components row, its
box model, and the entry's source file. The Components row counts the
registered components of the frame and their instances, such as
`2 in 4 instances`, or it says `None`. It leaves out while the frame's usage is
pending or unavailable. The box model of a frame has no padding.

The frame's label in the strip never breaks inside.

## Changes And Evidence

The [Changes section](./mokly-changes-controls.md#changes-section) of the
Browse tab holds the comparison evidence. An entry without the section shows
none. Decision: the Browse tab leaves the evidence out there, because for such
an entry it says only that nothing changed, or repeats the change status. The
cost is that some facts show nowhere, such as that an excluded change does not
affect the entry, which changed styles apply to a page outside Changes, and why
a document changed. Evidence availability, comparison-mode eligibility, and the
tab and the section that a state opens are independent authored states.

## Design Mockups

The [component inspector mockups](./mokly-component-inspector-mockups.md)
list the artboards for the right panel with their labels and links.
