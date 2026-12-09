# Layers Tree Layout

This continues the [Layers tree](./mokly-viewer-layers.md). It defines the
place and the size of the tree in Inspect, the separator that splits
Inspect's height between the tree and the details, and the indent and the
width of the tree's rows.

## Place And Size

The tree is the top part of Inspect in the right panel. It stands above the
Selection section, in its own scroll region. It shows while Inspect is
selected. The Browse tab and Changes do not show it. The catalogue stays in
view at the left. The tree takes the panel's full width: 312px, or 284px below
1180px.

A separator that the reader drags splits Inspect's height between the tree and
the details below it: Selection, Props, and Usage. The details scroll apart
from the tree, so a new selection scrolls them to the Selection section.

- The split starts with two fifths of the panel's body for the tree's region.
- The tree's region takes up to its share of the height, and less while its
  open rows need less.
- The separator keeps the tree's head and three rows above it, and the head of
  the Selection section below it.
- Up and Down move the separator by 16px, Home and End move it to its bounds,
  and a double-click restores the starting share of two fifths.
- The separator's grip turns accent-colored while it is hovered,
  keyboard-focused, or dragged, as the grip of the
  [catalogue's separator](./mokly-shell-design-navigation.md#catalogue-panel)
  does. The [focus design](./mokly-shell-design-focus.md#focus) keeps this
  accent grip for every split separator.
- The separator is named `Resize Layers`, and its value is the tree's share
  of the split in percent.
- The shell keeps the reader's split for each origin, as it keeps the
  [catalogue's width](./mokly-shell-design-navigation.md#catalogue-panel).
  It keeps the split as a share of the panel's body, so the split follows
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
a share, and a height can pass a shorter window.

## Indent And Width

Rows indent 12px for each level from an 8px root inset. A row draws one faint
1px guide for each ancestor level, as the catalogue tree draws its guides. A
row's name never wraps and never ends in an ellipsis. When the open rows are
wider than the tree's region, the region scrolls sideways, and a selection
scrolls its row's start into view. The hover fill and the selected fill of a
row span the region's whole scroll width.

Decision of the element inspection orchestrator on 2026-12-03: a name scrolls
sideways and never ends in an ellipsis, because the reader cannot widen the
right panel, and an ellipsis would leave a deep row almost no name. The step
is 12px, not the catalogue's 16px, because a page nests deeper than a
catalogue.

## Related Docs

- [Layers tree](./mokly-viewer-layers.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Shell navigation design](./mokly-shell-design-navigation.md)
- [Shell focus design](./mokly-shell-design-focus.md)
- [Shell canvas frames and compact layout](./mokly-shell-device-chrome.md)
