# Shell Catalogue Search Design

This continues the [shell design contract](./mokly-shell-design.md#layout). It
fixes the catalogue's search: its toggle in the head of the
[catalogue panel](./mokly-shell-design-navigation.md#catalogue-panel), its
field, and its keys. The [tag picker design](./mokly-shell-design-tag-picker.md)
fixes the tag picker at the end of the field.

Decision by Cal on 2026-12-22: the search stands in the catalogue panel, not
in the top bar, because it filters the catalogue. Its field opens in a row of
its own below the head, and every other control stays in view. A field in the
place of the title was rejected, because it hides the title and `Collapse all`.

## Toggle

The toggle is a 28px icon control with the 15px stroked magnifier, at the end
of the catalogue's head after `Collapse all`. In the catalogue sheet of the
[compact layout](./mokly-shell-device-chrome.md#compact-layout) it takes
presses on 40px around the same drawing, and the sheet's close control follows
it. `Search catalogue` is its accessible name. While the search is open, the
toggle fills with the soft accent and its icon reads in the accent.

A press on the toggle opens the search and moves focus to its field. Decision:
a second press closes the search, as Close search does, so that the pressed
look of the toggle has one meaning.

## Field

The open search shows its field between the head and the All/Changes filter,
across the panel's width: a muted field surface, 32px high, or 38px in the
sheet, led by the magnifier and ended by the tag picker control and Close
search. The field pushes the filter and the tree down and covers nothing. It
uses `Search catalogue` as its accessible name and `Search` as its placeholder,
covering screens, pages, and flows. Matching uses the single
[search rule](./mokly-folders.md#titles). Filtering hides empty groups and
opens retained groups, and composes with the All/Changes filter.

Close search, and Escape in the field or on a control beside it, clear the
query, close the search and return focus to the toggle. Escape first closes an
open tag picker. Decision:
a search that closes clears its query, because a hidden query would hide rows
without a visible reason.

The field shows whenever a query filters the catalogue, also when the reader
did not type it: an address or a host can bring the query, and a tag of the
Browse tab enters its term. Such a query opens the search and leaves focus
where it is. A field that the reader empties stays open. In the compact
layout a closed catalogue sheet keeps the search and its query, and opens again
with them.

## Search Keys

`⌘K` and Ctrl+K open the search and move focus to its field from anywhere in
the shell, and from a canvas frame
[outside its editable elements](./mokly-frame-canvas-input.md#keys). `/` does
the same while focus is not in a text field. In the compact layout the keys
also open the catalogue sheet. The toggle's tooltip names `⌘K` on Apple's
platforms and `Ctrl K` elsewhere, and the toggle and the field name the keys to
assistive technology. Decision: the tooltip names the key, not a hint in the
field, because the reader needs the key before the field is open.

At or above 900px, the open field also shows the platform's key hint
before the tag picker. Assistive technology skips the hint. The
[shell keys](./mokly-shell-keys.md) set the scope, matching and text-field
rules. Their off switch turns off `/`; the toggle and field then name
only the other two keys.

An embedded viewer whose host passes
[`onSearchKey`](./mokly-viewer-api.md) gives the same keys to the host in
place of the search. The tooltip, the toggle and the field then name no keys,
and the toggle still opens the search. The field shows no key hint.

## Related Docs

- [Shell design contract](./mokly-shell-design.md)
- [Shell navigation design](./mokly-shell-design-navigation.md)
- [Shell tag picker design](./mokly-shell-design-tag-picker.md)
- [Folders and search](./mokly-folders.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
