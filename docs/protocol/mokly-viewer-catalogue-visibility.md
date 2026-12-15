# Active Catalogue Visibility

This continues the [selection contract](./mokly-viewer-selection.md). The
[shell state](./mokly-viewer-shell-state.md#shell-tree-and-state) derives the
route from the URL. It defines how the catalogue shows the active row after
each route change. The [catalogue navigation contract](./mokly-navigation.md)
defines the links that change the route.

## Active Row

Every successful outer route change, including in-shell navigation, Back,
and Forward, establishes one navigation invariant: when the route has a
catalogue row, that row is visible and marked `aria-current="page"`.

To establish the invariant, the Browse shell must:

1. remove `aria-current` from every other row;
2. open each ancestor disclosure of the active row, including its Specs or
   Components section. The active row of a variant is its parent's row, as
   the [variant navigation contract](./mokly-variant-navigation.md) defines;
3. preserve unrelated folder disclosures;
4. clear a search query only when it would hide the destination;
5. switch Changes to All only when the destination is not changed and its
   row, a variant's parent's row, is not in Changes;
6. reapply navigation visibility after those adjustments; and
7. scroll the active row into the nearest visible part of the catalogue pane.

The catalogue sheet of the compact layout closes after navigation so it does
not cover the new screen. Its tree keeps the opened destination path for the
next time it is opened. A user may collapse the active path afterward; the
next route change re-establishes the invariant.

## Filters And Disclosure

Each user edit to search or the All/Changes filter opens groups to reveal the
rows matching the updated constraints. Reapplying the same active constraints
during a route change or a Serve publication must instead preserve groups the
user subsequently collapsed; only the destination row's ancestor path may be
reopened. Clearing every filtering constraint restores the disclosure state
captured before filtering began, except that an ancestor opened for the
navigated destination stays open so the active row stays visible.

Enhanced navigation preserves the selected viewport and colour scheme, and it
selects the right panel's tab under the
[panel rule](./mokly-viewer-shell-state.md#shell-tree-and-state). Filters and
search stay unchanged when the destination is already visible. Destination
queries for the view axes and removed-entry snapshots follow the
[shell destination contract](./mokly-shell-destinations.md).

## Related Docs

- [Viewer selection, events and imperative use](./mokly-viewer-selection.md)
- [Catalogue navigation](./mokly-navigation.md)
- [Variant navigation](./mokly-variant-navigation.md)
- [Navigation disclosure persistence](./mokly-disclosure-persistence.md)
- [Shell destination queries](./mokly-shell-destinations.md)
