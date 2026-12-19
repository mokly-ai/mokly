# Component Inspector Design

Status: A new selection can miss its scroll of the details to Selection: on a phone while the panel sheet is closed, which the follow-up item for a hidden scroller (`plans/follow-ups/hidden-scroller-loses-reveal.md`) fixes, and after a restored selection, which the follow-up item for a skipped reveal (`plans/follow-ups/inspect-reveal-skipped-after-restore.md`) fixes. The tab strip can scroll farther than needed after an arrow key, miss a resize that comes with a change of its tabs, miss a change of its tabs alone, fade the wrong edge in a right-to-left host, and leave a long selected label under a fade, which the follow-up item for the strip's reveal (`plans/follow-ups/panel-strip-reveal-misses-cases.md`) fixes. While a host holds the selected tab through `panelTab`, a second arrow key does not move past the next tab, which the follow-up item for the strip's arrow keys (`plans/follow-ups/panel-strip-arrow-keys.md`) fixes. A saved view shows no line where an element's holding component is used, until the use line item (`plans/follow-ups/saved-views-lose-component-use-line.md`) restores it.

## Right Panel

Every entry shares one inspector: the right panel, which floats over the
canvas while an entry is selected, or with no entry while a host gives tabs. The
[canvas stage](./mokly-shell-canvas-stage.md#canvas) owns its placement and
its size, and the [compact layout](./mokly-shell-device-chrome.md#compact-layout)
owns its bottom sheet. Its head is a strip of text tabs: Browse, Inspect, and
Changes, in that order, each where the entry has it, and last the
[host tabs](./mokly-viewer-api.md#host-tab) that a host adds, in the host's order. Every entry has the Browse
tab. An entry whose Inspect would hold nothing has no Inspect tab: a page, a
Markdown document, a use case, and a removed screen's previous version. Its
panel shows the Browse tab, and Changes where the entry has it. Changes shows
when the Changes filter lists the entry, or when the canvas offers the compare
modes under the [Changes screen controls](./mokly-changes-controls.md#screen-controls),
as a variant set does while any shown row compares. Decision: an entry whose
canvas offers the compare modes but that the Changes filter does not list,
such as a screen that only a changed component affects or an unmodified parent
whose saved variant changed, also has Changes, because its comparison lives in
that tab.

The selected tab sets what a click on the canvas does, under the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) contract:
the Browse tab acts on the page, Inspect selects, and Changes compares. It
also sets what the panel shows. Decision by Cal on 2026-12-03: the tabs are
the switch between these modes, not a control on the canvas or in the dock,
because one control for the mode and the panel leaves no state in which the
canvas and the panel disagree. Changes is a third tab, not a part of the
Browse tab. Decision by Cal on 2026-12-03: the first tab is labelled Browse,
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

A full page load selects the Browse tab. It selects Inspect when its route
names an instance, such as the route of a Used by link, and Changes when it
honours a comparison intent of the
[Changes screen controls](./mokly-changes-controls.md#screen-controls).
In-shell navigation selects Changes when the destination honours a comparison
intent, and Inspect when the destination's route names an instance. Otherwise
it keeps the selected tab when the destination has it. When the destination
does not have the kept tab, navigation selects the Browse tab.

- Decision by Cal on 2026-12-03: a full page load opens the Browse tab, not
  Inspect, a remembered tab, or a tab for each entry kind, because a reader
  first sees what the entry is and uses the page. A Used by link still opens
  Inspect. No address query sets the first tab. A host names the tab
  through `panelTab` under the [host tab](./mokly-viewer-api.md#host-tab)
  rules, by decision 2800 A.
- Decision: an honoured comparison intent selects Changes, not Inspect or the
  kept tab, because the link exists to show the comparison, and only Changes
  shows it.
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
2. The comparison evidence of an entry without Changes, under
   [Changes And Evidence](#changes-and-evidence).
3. Variants: a radio list that names the entry itself first and then its saved
   variants, with their count. Each changed row carries the
   [changed mark](./mokly-variant-navigation.md#navigation-rows), because the
   catalogue tree lists no variants.
4. Frames: the count of the shown frames, the
   [Frames filter](./mokly-shell-canvas-stage.md#frames-filter), and the
   [Highlight components](./mokly-component-explorer.md#highlight-components)
   switch.

The Browse tab's head shows the title, the change status and the Details rows
that the catalogue index gives at once. The description and the related docs
come with the routed entry's
[detail](./mokly-entry-details.md#entries-and-views). While the detail loads,
one line stands where the description goes: `Loading description…`. After
the detail failed to load, the line reads `Description couldn’t be loaded.`,
with an action that loads the route's details again. The Related docs row
shows only when the detail arrives and has related docs. Decision: one line
in the head shows the detail status, because the index cannot say whether
the entry has related docs. A description of more than three lines shows its
first three, which fade out, and a down arrow, Show more, shows the rest. The
arrow then points up, as Show less, and folds the text again.

A document's Browse tab holds its head alone.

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

1. The [Layers tree](./mokly-viewer-layers.md) of one frame's page, at the top
   of Inspect, in its own scroll region.
2. Selection: the selected frame, instance, or element, as
   [Selection](#selection) describes it.
3. Props: the entry's own props, with their field count; on an editable entry
   they are the [controls](./mokly-component-controls-design.md).
4. Usage: Used by and, when relevant, Affected screens, with independent
   screen Changes membership preserved.

Selection, Props, and Usage are the details below the tree. A separator that
the reader drags splits Inspect's height between the tree and the details, as
the [Layers tree layout](./mokly-viewer-layers-layout.md#place-and-size) says.
The details scroll apart from the tree, and a new selection scrolls them
to the Selection section. Props and Usage are folded sections: native
disclosures whose head names the section and its count where one is known.
Never combine the Layers tree, all props, and all usage lists into one
section. In Inspect, the section head on the canvas and the compact entry bar
still name the entry.

Props on a variant set edits one saved variant: the variant of the selected
frame, or of the frame that holds the selected instance. Variants, in the
Browse tab, chooses that frame. While nothing is selected, Props asks the
reader to choose a variant. Decision: Props on a variant set edits one frame's
variant, not the whole set, because each frame renders its own saved props.

## Selection

While nothing is selected, the Selection section reads
`Click an element on a frame to inspect it.` Decision: one hint that is true
for every click, because a click can select an element, and an element has no
props.

Whenever the [head of the Layers tree](./mokly-viewer-layers.md#head) shows
the line `Loading element details…`, the section shows the same line directly
below its own head: with nothing selected, with an instance selected, and with
a frame of a variant set selected. Both lines then describe the frame that the
tree lists. With nothing selected, the line stands above the hint, which
stays. The line is a plain note, not a status, so that a screen reader
announces the loading once, from the head of the Layers tree.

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

With an instance selected, the section's head holds a chip with the
instance's component, which opens the component's page, and the label of the
frame where the reader selected it. The section then lists the props and
slots that the instance's owner supplies, each value as code, as the
[explorer contract](./mokly-component-explorer.md#components-in-the-screen-inspector)
states. The instance's size, its box model, and its component's source file
follow. The box model draws the padding of each side around the content size,
as one image whose accessible name gives the same numbers in words. An
instance without a box model shows its size alone. The
[canvas selection presentation](./mokly-viewer-selection-presentation.md#sizes)
defines the sizes. On a frame whose element details are not available, a line below
the head reads `Element details aren’t available for this frame.`

With an element selected, the section's head holds a chip with the element's
[holding component](./mokly-viewer-element-selection.md#terms), or with the
entry when the element belongs to the entry, and the label of the frame where
the reader selected it. The chip of a holding component names the component
and its instance id, such as `Action · primary`, and selects that instance.
For slot content, the chip names the holding component too, such as the
Toolbar for the paragraph that Welcome passes into the Toolbar's slot. The
chip of an element that belongs to the entry names the entry. The section then
shows the element's tag, its `id` and its classes when it has them, its size
and its box model, and its source.

The source of an element is the line where its holding component is used,
after the component's name, such as
`Action at src/components/toolbar/toolbar.mokly.tsx:27`. This holds for an
element that a React render made, for slot content, and for an element that an
HTML screen or an HTML component template wrote. An element that belongs to
the entry shows the entry's source file without a line.

Decision by Cal on 2026-12-11: no element shows its own source line, because
only elements that an HTML file wrote have one, and each way to carry it
without element maps adds data to every page or family file.

With a frame of a variant set selected, the section's head holds a Frame chip
with the frame's size, and its rows name the variant and the scheme that the
frame shows.

The count of a section head never breaks inside, such as the frame label
`Desktop · Light` in the head of Selection. When the chip and the count do
not fit on one line, the count moves whole to the next line and stays at the
right edge. Decision of the element inspection orchestrator on 2026-12-08: the
count stays whole, because a count that breaks inside reads as two values. An
ellipsis on the chip was rejected, because it hides the component's name.

## Changes And Evidence

The [Changes tab](./mokly-changes-controls.md#changes-tab) holds the change
stepper, the host slot, the compared versions, the compare modes and the
comparison details. An entry without Changes shows its comparison evidence in
the Browse tab, after the head. Decision: that evidence sits
in the Browse tab, not in a Changes tab of its own, because the entry has no
change and no comparison to show there. Evidence availability,
comparison-mode eligibility, and the tab and the section that a state opens
are independent authored states.

## Design Mockups

The [component inspector mockups](./mokly-component-inspector-mockups.md)
list the artboards for the right panel with their labels and links.
