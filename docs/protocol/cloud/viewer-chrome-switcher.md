# Viewer Chrome: Switcher

This is the switcher sub-contract of
[Viewer chrome](./viewer-chrome.md#chrome-and-publication-identity): the search
of the publication switcher, its rows and its keys. The switcher is the
Branches tab of the [command palette](./viewer-chrome-palette.md), and every
tab of the palette has the same search and keys.

## Current Row

The Current row is the reference whose own address the reader is at, or the
branch that a project address shows. At one commit of a reference, or at a build of it, no row says Current, and the
reference's row is a link to its own address. Decision: the row leads back to
the branch, because a row that only closed the panel would leave the reader on
the commit.

## Search And Keys

The switcher's search is a combobox whose popup is a listbox of the rows, named
“Branches and pull requests”. Each group of rows in it is a group named by its
label. Each row is an option, and a row that leads somewhere is its link. While
the search has the focus, it names the active option as its active descendant,
and that option alone is selected, so assistive technology announces each move.
Decision: the rows are options, not links that a live region announces, because
a listbox is the standard popup of a combobox. On desktop the search takes the
focus once it can be searched. It keeps the focus while its keys work. A plain
ArrowDown or ArrowUp moves the active row, which wraps at either end. The active
row starts on the reader's reference. It stays in view when a read updates the
rows. Each edit of the search makes the first match active. A plain Enter opens
the active row, or closes the panel on the Current row. In a browser, Command or Control with Enter opens the active row in a new
tab and keeps the panel open. In the desktop app it acts as a Command-click on
the row's link, under the [desktop navigation
rule](./desktop-app.md#navigation). On the Current row it does nothing. Shift or
Option with Enter does nothing, also with Command or Control, because those
combinations are reserved. Escape closes the panel. The search draws no focus
ring. While it has the focus, the active row draws the [row focus
outline](./design-tokens.md#radius-elevation-and-focus) in its place. While no
row is listed, the text caret is its focus mark. The key strip names `↑` `↓`
Move and `↵` Open only while the search has the focus and a row is listed, and
`esc` Close always.
