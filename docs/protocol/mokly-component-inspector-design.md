# Component Inspector Design

Status: The shell has no Browse tab and no Layers tree yet, and it shows no element in Selection. [Milestone 18 of the element inspection plan](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the Browse tab, the split of the panel between the Browse tab and Inspect, and the tab of a page load. [Milestone 19](../../plans/element-inspection.md#milestone-19-the-layers-tree) shows the Layers tree at the top of Inspect and removes the Components section. [Milestone 8](../../plans/element-inspection.md#milestone-8-element-selection-ui) shows an element in Selection, with its chip and the empty hint.

## Right Panel

Every entry shares one inspector: the right panel, which floats over the
canvas while an entry is selected. The
[canvas stage](./mokly-shell-canvas-stage.md#canvas) owns its placement and
its size, and the [compact layout](./mokly-shell-device-chrome.md#compact-layout)
owns its bottom sheet. Its head is a strip of text tabs: Browse, Inspect, and
Changes, in that order, each where the entry has it. Every entry has the Browse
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
  Inspect. No viewer prop and no address query sets the first tab.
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
2. The rationale, in a section named for the entry's kind, such as
   `Why this screen`.
3. The comparison evidence of an entry without Changes, under
   [Changes And Evidence](#changes-and-evidence).
4. Variants: a radio list that names the entry itself first and then its saved
   variants, with their count. Each changed row carries the
   [changed mark](./mokly-variant-navigation.md#navigation-rows), because the
   catalogue tree lists no variants.
5. Frames: the count of the shown frames, the
   [Frames filter](./mokly-shell-canvas-stage.md#frames-filter), and the
   [Highlight components](./mokly-component-explorer.md#highlight-components)
   switch.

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
the Layers tree's [place and size](./mokly-viewer-layers.md#place-and-size)
say. The details scroll apart from the tree, and a new selection scrolls them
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
[canvas selection](./mokly-viewer-selection-canvas.md#sizes) contract defines
the sizes. On a frame whose element details are not available, a line below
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

The source is the element's own line, such as its line in an HTML template,
in the file of the element's
[writer](./mokly-viewer-element-selection.md#terms). An element without its
own line, such as an element that a React render made, shows the line where
its holding component is used, after the component's name, such as
`Action at src/components/toolbar/toolbar.mokly.tsx:27`. React slot content
has no own line either, so its source is the line where its holding component
is used, such as the line where Welcome uses the Toolbar. An element without
its own line that belongs to the entry shows the entry's source file without a
line.

With a frame of a variant set selected, the section's head holds a Frame chip
with the frame's size, and its rows name the variant and the scheme that the
frame shows.

## Changes And Evidence

The [Changes tab](./mokly-changes-controls.md#changes-tab) holds the change
stepper, the host slot, the compared versions, the compare modes and the
comparison details. An entry without Changes shows its comparison evidence in
the Browse tab, after the head and the rationale. Decision: that evidence sits
in the Browse tab, not in a Changes tab of its own, because the entry has no
change and no comparison to show there. Evidence availability,
comparison-mode eligibility, and the tab and the section that a state opens
are independent authored states.

## Navigation And Metadata

Artboards contain no navigation footer for browsing mockup states. The Design
catalogue hierarchy links every owning page and its child galleries.
Saved-variant, usage, component, and instance links stay inside the depicted
product where they belong. Canvas links stay inside the Canvas family: a
control opens the Canvas artboard that shows its outcome, and a control without
one is a picture of itself. Every `aria-current="page"` link must point to the
rendered artboard's path, even when multiple states share a component/screen
title. Selection within a component or tree can use non-page current-item
semantics.

Display labels never identify the current destination or synthesize a
filename. Each depicted component shows the same display name, id, source
path, and description in the head of the Browse tab and in its source
references. The mockups' tabs, folded sections, toggles and sheets need no
script, so they work in sandboxed Browse frames and directly from disk. Each
artboard declares its tab, its unfolded sections and the section that the
panel opens scrolled to.

## Design Mockups

The `design/canvas/**` family depicts the right panel in both viewports. Each
entry's files derive from its path under the
[artifact path contract](./mokly-artifact-paths.md):

| Entry                                | State                                                                                                                                                                                                                                              |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `design/canvas/inspect/unchanged`    | An unmodified, light-only screen on the Browse tab, with no Changes tab                                                                                                                                                                            |
| `design/canvas/inspect/selection`    | An instance selected on Mobile · Light, with its row marked in the Layers tree; saved states select the Toolbar and its Actions                                                                                                                    |
| `design/canvas/inspect/sections`     | Usage unfolded below the selection and the Layers tree                                                                                                                                                                                             |
| `design/canvas/inspect/props`        | Props unfolded below the Layers tree                                                                                                                                                                                                               |
| `design/canvas/inspect/frames`       | The Frames filter of the Browse tab with Dark off and Highlight components on                                                                                                                                                                      |
| `design/canvas/elements/selected`    | The first Action's button selected by a click inside that selected Action, with its path open in the Layers tree                                                                                                                                   |
| `design/canvas/elements/hover`       | The hover outline of the element that the next click selects; a saved state outlines a nested Action                                                                                                                                               |
| `design/canvas/elements/outside`     | An element outside every component; a saved state selects Invoice's pay button                                                                                                                                                                     |
| `design/canvas/elements/path`        | The Toolbar's top element selected from its Layers row; a saved state selects the row one step down                                                                                                                                                |
| `design/canvas/elements/unavailable` | A frame without element details, where component inspection stays and the Layers tree shows component rows only                                                                                                                                    |
| `design/canvas/stage/component-set`  | A variant set on the Browse tab; saved states choose a variant, show the set on Inspect, and select the Toolbar's Actions on Inspect; on the Browse tab, a selection made in Inspect stays, which the canvas does not draw                         |
| `design/canvas/outcomes/added`       | Details, an added screen, on the Browse tab; saved states show Changes, Details on Inspect with nothing selected and no phone sheet (`inspect`), the same state with the Inspect sheet open (`inspect-sheet`), and its instances selected          |
| `design/canvas/browse/link`          | Welcome on the Browse tab with the pointer on a link: no outline, and a click follows the link                                                                                                                                                     |
| `design/canvas/browse/highlight`     | Highlight components on in the Browse tab: the masks and the labels draw, and the links still follow                                                                                                                                               |
| `design/canvas/browse/variant`       | The Toolbar's variant set on the Browse tab, with Default chosen in Variants                                                                                                                                                                       |
| `design/canvas/browse/page`          | An unchanged page, which has no Inspect tab, so its panel shows the Browse tab alone                                                                                                                                                               |
| `design/canvas/browse/selection`     | Welcome on the Browse tab while a selection made in Inspect stays, which the canvas does not draw                                                                                                                                                  |
| `design/canvas/layers/default`       | Inspect with nothing selected and the Layers tree at its default depth; saved states close the phone sheet (`closed`), turn Highlight components on (`highlight`), and select a nested Action at the highlight's nested depth (`highlight-nested`) |
| `design/canvas/layers/element`       | An element selected, with its path and its own row open in the Layers tree; a saved state shows a row hover and its canvas outline (`hover`)                                                                                                       |
| `design/canvas/layers/slot`          | Slot content selected: the chip and the pill name the Toolbar, and the slot row names Welcome as the writer                                                                                                                                        |
| `design/canvas/layers/components`    | A frame without element details, with component rows only, nested as the usage ranges nest on the page                                                                                                                                             |
| `design/canvas/layers/sheet`         | Inspect split at a dragged separator; on a phone, the Inspect sheet holds the tree above the details, with no separator                                                                                                                            |

The [comparison pane designs](./mokly-comparison-pane-designs.md) list the
artboards of the Changes tab.
