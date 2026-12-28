# Layers Tree Layout

Status: A new selection can miss its scroll of the details to Selection after a restored selection, which the follow-up item for a skipped reveal (`plans/follow-ups/inspect-reveal-skipped-after-restore.md`) fixes. A kept share can draw the tree shorter than its head and three rows after the split or the tree's head changes height, which the follow-up item for the split's bounds (`plans/follow-ups/inspect-split-draws-outside-its-bounds.md`) fixes.

This continues the [Layers tree](./mokly-viewer-layers.md). It defines the
place and the size of the tree in Inspect, the separator that splits
Inspect's height between the tree and the details, and the indent and the
width of the tree's rows.

## Place And Size

The tree is the top part of Inspect in the right panel. It stands above the
Selection section, in its own scroll region. It shows while Inspect is
selected. The Browse tab does not show it. The catalogue stays in
view at the left. The tree takes the panel's full width: 312px, or 284px below
1180px.

A separator that the reader drags splits Inspect between the tree and the
details below it, which Selection fills. The split's height is the height of
the panel's body at the panel's
[full height](./mokly-shell-right-panel-size.md#height). The details scroll apart from the
tree, so a new selection scrolls them to the Selection section.

- Until the reader moves the separator, the tree's region takes the height of
  its head and its open rows, up to one half of the split's height.
- Once the reader moved the separator, the tree's region takes the reader's
  share of the split's height, whatever the number of its open rows, so the
  reader can move the separator below the last row.
- The separator keeps the tree's head and three rows above it, or the drawn
  tree while it is shorter, and the
  [strip](./mokly-component-inspector-design.md#selection) of the Selection
  section, 36px high, below it.
- Up and Down move the separator by 16px, Home and End move it to its bounds,
  and a double-click restores the starting height.
- The separator's grip turns accent-colored while it is hovered,
  keyboard-focused, or dragged, as the grip of the
  [catalogue's separator](./mokly-shell-design-navigation.md#catalogue-panel)
  does. The [focus design](./mokly-shell-design-focus.md#focus) keeps this
  accent grip for every split separator.
- The separator is named `Resize Layers`, and its value is the tree's share
  of the split in percent. Its range is its bounds, measured at each change
  of the split's height, the tree's height, or the head's height, in whole percent rounded
  inward, and its value stays inside that range.
- The shell keeps the reader's split as the
  [shell state](./mokly-viewer-shell-state.md#shell-tree-and-state) keeps
  each width and split, as it keeps the
  [catalogue's width](./mokly-shell-design-navigation.md#catalogue-panel).
  It keeps the split as a share of the split's height, so the split follows
  the window's height.

In the [compact layout](./mokly-shell-device-chrome.md#compact-layout), the
Inspect sheet holds the tree at its top and the details below it. The sheet
has no separator, because the sheet's grabber already takes a drag. Its tree
takes up to two fifths of the sheet's body at each sheet height, and less
while its open rows need less.

Decision by Cal on 2026-12-03: the tree is the top part of Inspect, not a tab
of the catalogue panel, because the catalogue, the tree, and the details then
all stay in view. A tab beside the catalogue was rejected, because the
catalogue would hide while the tree shows. Decision of the element inspection
orchestrator on 2026-12-03: the reader sets the split at a separator, because
a fixed share gives a deep path no more room, and a tree that folds to its
head leaves the tree out of view. The separator takes the keys and the
double-click of the catalogue's separator, the model of this call, turned to
the vertical. Decision of the element inspection orchestrator on 2026-12-09:
the shell keeps a share, not a height in pixels, because the split starts as
a share, and a height can pass a shorter window. Decision of the element
inspection orchestrator on 2026-12-09: the range names the bounds that Home
and End reach, as the catalogue's separator does. A range of 0 to 100 was
rejected, because the moves never reach it. Decision by Cal on 2026-12-24: the
tree starts at the height of its open rows, not at one half, because the panel
fits its content. Decision by Cal on 2026-12-17: a share that the reader chose
holds past the last row, because a region that shrank to its open rows held the separator there,
and the reader could not move it down until more rows opened.

## Indent And Width

Rows indent 12px for each level from an 8px root inset. A row draws one faint
1px guide for each ancestor level, as the catalogue tree draws its guides. A
row's name never wraps and never ends in an ellipsis. When the open rows are
wider than the tree's region, the region scrolls sideways, and a selection
scrolls its row's start into view. The hover fill and the selected fill of a
row span the region's whole scroll width. The selection's row keeps its
selected fill under the pointer.

Decision of the element inspection orchestrator on 2026-12-03: a name scrolls
sideways and never ends in an ellipsis, because the reader cannot widen the
right panel, and an ellipsis would leave a deep row almost no name. The step
is 12px, not the catalogue's 16px, because a page nests deeper than a
catalogue. Decision of the element inspection orchestrator on 2026-12-09: the
selected fill wins under the pointer, because a row that the reader just
pressed must read as selected. A mixed fill of both states was rejected,
because it needs a new colour and a mockup state.

## Related Docs

- [Layers tree](./mokly-viewer-layers.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Shell navigation design](./mokly-shell-design-navigation.md)
- [Shell focus design](./mokly-shell-design-focus.md)
- [Shell canvas frames and compact layout](./mokly-shell-device-chrome.md)
