---
path: "app/viewer/canvas-parts"
---

# Canvas Viewer Parts

This page continues the [viewer component library](./README.md). It
describes the parts of the Canvas viewer, the tabs of the right panel, the
Changes section, the palette scope of a Canvas root, and the Canvas scaffolds
that the `app/viewer/**` family composes.

## Parts

The `keys` group holds the keyboard parts, which render the package's parts:
the key caps, the key tooltip, the key sheet and the control that opens the
sheet. `keys/key-cap` renders `KeyCap` of `@mokly/ui`, a cap for each key,
with the drawn `⌘`, `⌃` and `⇧` of an Apple platform or the words Ctrl and
Shift of the other platforms; a single-character key carries the mark that
the key sheet dims while its switch is off. `keys/key-tooltip` renders the
package's key tooltip: a control's name and its key on the ink fill, above or
below the control. `keys/key-sheet` renders the static form of `KeySheet`:
its head with Keyboard shortcuts and Close, the Single-key shortcuts switch, a
native switch on its own row, and every key by group in two columns, one on a
narrow sheet. `keys/key_table.ts` holds its groups, and `keyName` turns each
drawn chord into the package's key name, which the key hints also read
through `keys/key_hint.tsx`. `keys/keys-button` renders the package's
Keyboard shortcuts button beside the zoom pill, and in the dock of a narrow
window on a computer, which `panels/phone-dock` holds where its `keys` prop
asks for it. The zoom pill's zoom level zooms to 100%, and the pill, the tabs
and the button each name their key and draw their tooltip under a hover that
their `hint` prop names. A group index holds at most five components, so the
four keyboard parts take a group of their own.

The `canvas` group, the `panels` group, the `changes` group, the inspector's Frames filter,
box model, and Layers tree, and the row readers of the `chrome` group draw the
Canvas viewer that the `app/viewer/**` family depicts: `canvas/canvas-frame`, a bare frame with its mono label and its
size tag in whole CSS pixels that holds a screen at its nominal size scaled
by the zoom, in the frame's own scheme, and an unclipped overlay, such as a
selection, that its caller places at the frame's scale; a component's frame
takes its document's measured size, names its saved variant, or the
component's title for its own example, such as `Action · Light`, and keeps
its whole label also where the frame is narrower, except in Side by side; the
frame that holds the selection lights its label; in a comparison the frame
holds both versions in the shipped stacked layers, or names its version in a
tag in Side by side; a use case's step frame leads its label with the step
number, links its title to the step's screen, and reads its description below
the label; a frame that keeps its light view under Dark adds `Light only`
after its name; while another frame is active, a frame dims, with a veil of
the canvas colour over its document that takes no input, at 40% over a frame
of the canvas's own scheme and at 25% over a frame of the other scheme,
while its label stays clear and its overlay stays above the veil; a late
frame, whose page is not ready one second after its load starts, takes no
input, dims the earlier page that it keeps under the same veil, also where
it is active or in the compact layout, and holds `Loading…` in its middle in
the style of the frame's error note, or the note alone before its first
page; a frame whose live screen did not start keeps its static page clear
and open to input, and holds the package's note at its bottom with Try
again;
`canvas/zoom-pill`, zoom out, the zoom level, zoom in
and Fit, whose Fit-only form the dock holds; `canvas/selection`, the
selected instance's or element's outline with eight handles, its name and
size tags, and the redline of its padding from inside its border to its
content, where an element's name tag reads its tag and first class, a
selected frame's outline with a handle at each corner and its size, or,
under the pointer, the thin outline and soft name tag of what the next
click selects, whose marks keep their size at every zoom, or another
person's selection, the package's selection of other readers: their outline
3px outside the element and their name in a tag of their colour;
`canvas/pointer`, the reader's pointer over a frame, which an artboard draws
where its state depends on it, the hand of a mouse with its fingertip on the
point or the ring of a tap on a phone, and which the viewer itself never
draws; `canvas/cursor`, the package's pointer of another person, the arrow in
their colour with their name in a tag, which an agent's tag ends with the
Agent badge, and whose tip its caller places at a frame point plus a screen
offset; `chrome/row-readers`, the package's readers of a catalogue row, the
first avatars of the people who have the row's entry open and the count of
the rest, which a drawing anchors to the end of the shipped row, because the
rows of the navigation part carry no readers;
`canvas/swipe-divider`,
Swipe's divider over a frame, with its grip and the Before and Current tags;
`panels/floating-panel`, the floating catalogue and right panel, and their
bottom sheets with a grabber and a close control; `panels/panel-tabs`, the
right panel's text tabs, which also set what a click on a frame does:
Browse, Inspect on an entry that a reader can inspect, a screen or a
component, and after them the tabs that a host adds, in the host's order, drawn in the floating panel, below the panel step, or in
a phone's panel sheet, where tabs that pass the strip's width scroll
sideways under a fade at the edge that hides them, and the strip opens
scrolled to show the selected tab whole; `panels/phone-dock`, the phone's
dock with Catalogue, the current tab, Browse with its eye, Inspect,
or a host's tab with the host's icon and label, and Fit while the canvas
holds a section that is not a fixed document; `changes/change-stepper`, the pill on the
canvas with the entry's place among the branch's changes, Previous change
and Next change; `changes/compare-modes`, the compare modes as one row of
icons whose tooltips give their names and keys, and Scroll together and Refresh;
`changes/changes-section`, the section that holds a host's content, the compare
modes and the comparison details, whose fold `changes/comparison_fold.tsx`
renders from the package; `inspector/frames-filter`, the viewport and scheme
toggles with the Highlight components switch; and `inspector/box-model`,
the selected instance's padding on each side around its content size inside the
border and the padding; and `inspector/layers-tree`, the shipped `@mokly/ui`
Layers tree of the frames that the canvas shows, drawn as a static depiction:
its head with the label `Layers`, the count of the frames, and one line at
most, for a current frame whose usage waits or cannot be inspected, or whose
element details load or are missing; then one row for each frame, and under
the current frame's row one row for each element, component, and slot under an
open row, in a region of its own that scrolls both ways, each row indented
12px for each level from an 8px root inset with one faint guide for each
ancestor level, a name that never wraps, and a hover or selected fill across
the region's whole scroll width; and under the tree the separator, a picture
of its grip in the control edge, which a phone's panel sheet does not draw.
The part wraps the tree in the tree's part of the mockups' own split of
Inspect: where the reader dragged the separator, the tree takes up to that
share of the panel's height. One prop holds the state of the current frame's tree:
waiting or unavailable with nothing to list, or listed, with the rows:
element rows, or component rows alone while the frame's
element details load or where it gives none. The view turns that state into
the package tree's head and rows. The compact form shows one frame, so its
tree lists one frame row and counts `1 frame`, also in a desktop render, which
turns compact below the shell's breakpoint. With nothing selected, the part
draws a row for each frame that the compact frame picker offers, and the
frame's own picker rule shows the picked frame's row with the frame.
The `CANVAS_SAMPLES` set of `metadata.ts` names them, and `LibraryHost`
gives their sample root the Canvas palette scope that a Canvas artboard's
root carries. A static artboard runs no script, so each control links to the
Canvas artboard that shows its outcome, a control without one is a picture
of itself, and the toggles, the switch, and the compact frame picker are
native controls that the Canvas stylesheets read in place. A use case draws its
stage, its frame count, and its zoom once for each state of the Frames filter
through `../canvas/parts/filter_states.tsx`, and the stylesheet shows the state
of the checked toggles.

## Tabs of the right panel

The right panel's tabs split today's inspector. Browse draws the entry: the
head with its Details rows, the Changes section, Variants, the Frames filter with Highlight
components, and Used by, which draws the shipped usage list. While the
route's details load, Browse's head shows `Loading description…` in place of
the description. After a failed load, it shows `Description couldn’t be loaded.`
with Try again. Inspect draws the selection: the Layers tree at its top, and
under the separator the details in a scroll region of their own, the Selection
section. `../canvas/parts/selection_section.tsx` draws it: the shipped strip
with the Detail and Props icon tabs and the label of the selection's frame, and
under it the chip and the body of the tab that the artboard names. The other
tab links to the artboard that shows it, where one exists. Detail holds a
selected instance's size, box model, and source, a selected element's tag,
`id`, classes, box model, and source, or a selected frame's size, components,
box model, and source. Props holds a selected instance's props in metadata
rows, or the edit form of the entry that a selected frame shows, and it is off
for an element. The line under the chip says that the frame's element details
load, or that the frame gives none. With nothing selected, the section draws
the hint, with the loading line above it while the element details load.
A page, a Markdown document, a use case,
and a removed screen's previous version show Browse alone. Each row of the Layers tree and the owner chip link to the
artboard that shows their element or instance selected, where one exists, and
are pictures otherwise. A component opens as its variant set, so Props
edits the saved variant of the selected frame; choosing a variant in Browse selects its Light frame, and
on a phone its frame of the scheme that the artboard renders in.
`../canvas/parts/instance_records.ts` holds each entry's instance records,
with each instance's frame, outer box, border, and padding, from which the
box model and the samples of `inspector/box-model` and `canvas/selection`
derive their sizes. A record can also name the artboard that shows its
instance selected while the frame's element details load, which the
instance's Layers row opens whenever the tree shows them loading. `../canvas/elements/parts/records.ts` holds the element
records of the Element selection states in the same form, with each element's
owner and source. `../canvas/parts/layer_screens.ts` and
`../canvas/parts/layer_components.ts` hold the Layers trees of the depicted
views, which follow the elements and the usage records of the example's
static build. The failed story's tree, in
`../canvas/stories/parts/inspect.tsx`, follows the error document that Mokly
writes in place of a story that could not render. One builder of
`../canvas/parts/layers.ts` turns a tree, its status, and the reader's state
of it into the tree's prop, the rows of its nodes: at
the default depth only the element and slot rows that hold a component stand
open, so the paths down to the outermost components show, every other row
stands closed, and a selection opens each row on its path and its own row,
whatever its kind. A frame without element details, or whose element details
load, lists its component rows alone. `../canvas/parts/element_details.tsx`
draws the Selection section's note from the package's two lines that say why,
which the shipped Layers head and Selection section also read. A static
artboard opens the panel, or Inspect's details,
scrolled to the selection, and the tree's region scrolled to the selected row. The
Canvas family shows each component as the example defines it:
`../canvas/parts/component_identity.ts` reads the title, the description, and
the tags from the definitions under `examples/basic/src/components`, and every
head, selection, chip, source line, usage row, and tree row reads that record.

## Changes section

Browse draws the Changes section directly below the entry's head and above
Variants, on an entry that has something to compare: a screen or a component
whose canvas offers the compare modes, a page that lists changed files,
and a use case whose steps changed. Its parts come in one order: a host's
content, the compare modes, and the comparison details. A page has no compare
modes. A use case has no compare modes and no fold: its `Changed step:` lines
stand open. An added screen, a removed screen, and a document have no section.
The [Changes section contract](../../../protocol/mokly-changes-controls.md#changes-section)
says what the section shows while an entry's details load.

The comparison details are the shipped comparison evidence in the shipped
fold, which starts closed. An artboard whose own subject is the details draws
the fold open. In a mode other than Current, the evidence starts with the
outcome line of each compared frame, such as
`Desktop · Light · Screen changed`, which
`../canvas/parts/frame_outcomes.ts` words from the frames of the stage. The
compare modes apply to the frames: Overlay and Difference stack both versions
in each frame in the shipped layers, Swipe splits each frame at one divider,
and Side by side shows each compared frame's two versions next to each other,
which the compact frame picker narrows to one pair. A comparison cannot be
highlighted.

The change stepper stands on the canvas, left of the zoom pill, on every entry
that the Changes filter lists, in every tab, also while the entry loads. On a
phone it stands above the dock and hides while a sheet is open, and the pill of
a selection takes its place. `../canvas/parts/change_steps.tsx` counts the
entry's place from the changes of the depicted branch.

## Palette scope

The palette scope is `canvasScope` of `../parts/canvas_palette.ts`, the one
module that maps the Canvas palette of `@mokly/ui`, imported by repository
path, to custom properties: the Canvas roles as `--cv-*`, and the shell tokens
that the package components read, each mapped from a Canvas role, so the
package's top bar, catalogue, chips, and metadata rows draw in Canvas. The
scope declares them in the root's inline style. A role that the palette lacks,
such as the hover fill, the frame ring, and the shadows, mixes Canvas roles in
`design-canvas.css`; the change and removal statuses keep the theme's values.

## Scaffolds

The Canvas scaffolds live in `../canvas/parts/`: `CanvasShell` draws the top
bar, the floating panels over the dot-grid canvas, the change stepper on an
entry that Changes lists, the zoom pill while the
canvas holds a section that is not a fixed document, and the dock, and turns compact below the shell's
breakpoint and in every mobile
render, where only the sheet that a state opens is drawn, at its expanded
height where the state asks, and where the pill above the dock names a
selection on Inspect. A screen's Inspect with a selection also holds a copy
of itself with the selection cleared, and the pill names the selection's
frame: once the compact frame picker shows another frame, the compact form
shows that copy, with the tree of the picked frame at its default depth and
the Selection hint, and hides the pill, as the product clears a selection
whose frame the stage no longer shows; `CanvasStage` draws the selected entry's section with its frames,
panned onto a frame where the state asks, with what lies over each frame,
such as the selection, and the compact entry bar with the frame picker,
which a variant set shows only once a selection picks a frame, and then that
frame alone. The picker lists a screen's Mobile frames before its Desktop
frames, Light before Dark, as the shell's picker does. The compact form
opens a screen on the frame that holds its selection, else on its Mobile
frame in the scheme that the artboard renders in, or on the first frame
that the picker lists where the picker does not list that one;
`../canvas/parts/picked_frames.ts` decides it for every Canvas stage, and
the frame that choosing a saved variant selects. While a stage draws its
frames at less than 60% of their size, as the compact form draws a desktop
frame, the frames draw no highlight labels and no selection tags. Each
frame stands in a slot that draws no box. The Frames
filter hides the slot, so a frame that it turns off stays hidden whatever
rule shows the frame, and each frame takes its grid cell by its viewport
and scheme, so the filter keeps one row per scheme when it hides a
viewport. They take the destination, the viewport, the catalogue's
filter and row, the entry's title, path, and status, a render of each
frame's sketch by viewport and scheme, and the body of the selected tab.
While one frame is active, `CanvasStage` dims every other frame. The active
frame is the frame that holds a drawn selection, or the frame that a state
names: a selection that Browse or Changes keeps without drawing it, or a press
in a frame's page. Both versions of a Side by side pair stay clear. Nothing
dims in the compact form, where every frame is active, or while the Frames
filter hides the active frame.
`CanvasStage` draws the selection that a state gives it over the frame that
holds it, and lights that frame's label: an instance's selection, as Inspect
draws it, an element's, or a whole frame's. That frame's highlight draws no
label for a selected instance, because the selection's name tag takes its
place, while the size tag keeps its place below the selection. In a mobile
render, while the panel sheet of the Browse tab or Inspect is open, the stage
moves that frame up the least distance that puts the selection's marks 8px
above the sheet at its first height. Where the marks do not fit between the
entry bar and that place, it moves the frame until the top of the selection's
name tag, or of a selected frame's label, meets the bottom of the entry bar,
and the lower part of the marks stays under the sheet. A state can keep that
pan with the sheet closed. `ScreenSelection` composes them for a screen with an instance
selected, and `VariantSetArtboard` for a variant set with or without a
selection; Browse and Changes keep an instance's selection without drawing it,
so their highlights keep every label. The
catalogue's selected row, which the shipped tree marks as the current page,
opens the artboard that renders it. Every other row keeps the right panel's
tab: unless the state names the row's artboard, it opens the link that the
tab strip of its own destination draws for that tab, else that strip's
Browse link, else the destination itself. A depicted view that the shell
highlights shows its highlight also where no switch is drawn, as on Inspect
and in the compact form while the panel sheet, which holds the switch, is
closed. A highlight label opens the selection that the shown entry's
instance records give in the label's view, in either state of the switch:
every frame of a screen shows its one view, and each row of a variant set
another example. A label of another row, of an entry without records, such
as a use case, or of a sketch drawn inert is a picture. Canvas links stay inside the Canvas family:
`../canvas/parts/destinations.ts` names its artboards, and the `canvas`
transitions of each artboard's navigation state name the artboards that its
tabs, zoom controls, Fit, dock, selection pill, and sheet close open. A state
that both tabs draw, such as a state of a variant set or Welcome with
Highlight components on, is one pair in
`../canvas/parts/tab_pairs.ts`, its artboard on Browse and on Inspect: each
artboard's tab opens the other, and a Variants row opens the pair's Browse
artboard, so a static build's states link only to states of a static build.
`CanvasShell` gives its canvas the selected tab, and on Browse the page
sketches of Welcome and Details follow their links: the text links, their
own Actions, and the Toolbar's Actions open the artboards of the screens
that they name, as the catalogue's rows do, and so do the Getting started
page's link to Welcome and the Actions of the Toolbar's own examples. On
Inspect, in a comparison, in a library sample, and on a branch of its
own, they stay inert.
