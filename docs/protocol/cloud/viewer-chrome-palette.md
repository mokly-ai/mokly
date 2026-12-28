# Viewer Chrome: Command Palette

Status: The blocked-cookie state of the Screens tab still offers **Open catalogue in a new tab**, as the stage card does, until the blocked-cookie message item (`plans/follow-ups/blocked-cookie-message-has-no-words.md`) gives both their words. The Threads tab waits for Milestone 7 of the threads plan (`plans/threads.md#milestone-7-new-thread-and-the-palette-in-the-app`), and the app draws the Branches tab until then.

This is the command palette sub-contract of
[Viewer chrome](./viewer-chrome.md#chrome-and-publication-identity): one
search over the threads, the branches, the history, the screens and the actions of the
viewer, in tabs.

## Opening

The palette is one panel of the viewer. Its tabs are All, Threads, History, Screens and Actions, in this order. Each tab is a `panel` value of the
[viewer address](./viewer-address-state.md#panels-settings-and-history):

| Tab     | `panel`   | Opened by                                                                               |
| ------- | --------- | --------------------------------------------------------------------------------------- |
| All     | `search`  | ⌘K, Ctrl+K and `/`                                                                      |
| Threads | `threads` | The publication pill, Choose another thread and Shift+B when the pill names a reference |
| History | `history` | The History control and Shift+H                                                         |
| Screens | `screens` | Its tab                                                                                 |
| Actions | `actions` | Its tab                                                                                 |

The viewer takes ⌘K, Ctrl+K and `/` where the package hears them, on its
embedded root and from a canvas frame, through
[`onSearchKey`](../mokly-viewer-api.md). The catalogue's
[own search](../mokly-shell-design-search.md) stays in the catalogue and
filters it. It names no key, because the keys open the palette.
Slash follows the [Single-key shortcuts switch](../mokly-shell-keys.md#off-switch).
The catalogue's search field also hides its key hint while the keys open the palette.

Decision: the pill and History open tabs of the palette, rather than panels of
their own, because a separate panel would give a second list of the same
threads.

## Frame

The panel is named Search. On a pointer surface it is a 620px card near the
top of the viewer, with a fixed height so that a change of tab does not move
it. On a compact surface it is the bottom sheet of every viewer panel. The bar
holds the search field and Close. The tabs follow the bar, as a navigation
named “Search in”, and each tab is a link to its address. The open tab is the
current page. The [key strip](#search-and-keys) ends a pointer
surface's card, on every tab.

The search is shared by every tab. A change of tab keeps the typed text, and
the field of the new tab takes the focus on a pointer surface. Each tab's
field names what it searches as its placeholder: All searches threads,
branches, history, screens and actions.

## Tabs

Each tab lists its rows as the options of one listbox, in groups, with the same
[search and keys](#search-and-keys).

- **Threads** lists the default branch and then the active
  [threads](./threads.md), the newest activity first, each with its person,
  its title and its branch. The group "Add from a branch or pull request"
  follows, with the branches and then the pull requests that belong to no
  thread, whose rows follow the
  [row rule](./viewer-build-navigation.md#history-and-threads). A search
  matches a thread's title and branch, and it also lists the archived threads
  in the group Archived.
  - A press on a thread opens its address, and an archived one is restored.
  - A press on a branch or a pull request makes its thread through
    [Open](./threads.md#open), and then opens the thread's address. For a
    reviewer, and for a fork's pull request, the press opens the reference's
    own address and makes no thread.
  - When that write fails, the palette stays and shows its cause by the
    [Write failure](./folio-chrome.md#compositions) rule.
  - A reader without [member access](./agent-sessions.md#roles) gets the
    branches and the pull requests alone, with the default branch first.
  - A list that reached its [cap](./viewer-address-state.md#entry-and-resolution)
    says how many rows it read. A project with no branches says so, and offers
    Set up publishing to an administrator.
  - When the read of the threads fails, the tab shows "Threads couldn’t load"
    with Try again.
- **History** lists the commits of the open reference by day, as
  [Viewer history](./viewer-history.md#the-history-tab) says. The search
  matches each row's title, author, time and short SHA, and Build failed.
- **Screens** lists the open catalogue's entries that the catalogue's
  [search rule](../mokly-folders.md#titles) keeps, in catalogue order, through
  `catalogueSearch` of `@mokly/viewer`. It lists screens, components, use
  cases and documents, but no pages, in a group for each outermost folder.
  Each row names its kind and whether it changed. The selected entry says
  Current. Choosing a row selects it and closes the palette. A publication
  with no catalogue index has no screens to search, and the tab says so.
  While the catalogue cannot open, the tab gives the stage's way on: Screens
  couldn't load with Try again after a failed read, the
  [blocked-cookie message](./viewer.md#catalogue-isolation) while the browser
  keeps its cookie out, and Screens couldn't load with
  Reload after a version failure.
- **Actions** lists the viewer's actions in three groups. This thread: New thread,
  Share, Copy link, and Show changes only or Show all screens. Project:
  Switch project and Settings. Account: the theme switch, Docs, Changelog,
  [Send feedback](./feedback.md) and Sign out, or Sign in for a [reader who is
  not signed in](./viewer-chrome-account.md#signed-out-readers), who has no
  Project actions and no Send feedback. Send feedback has no other control.
  Every other action shows only where the viewer offers the same control, and
  it does what that control does: Copy link shows where Share shows, and it
  copies the link that Share shows. Each action closes the palette, or opens
  its panel or dialog in the palette's place.
- **All** lists a few rows of each other tab. With an empty search it lists
  the five threads with the newest activity, the first five changed
  screens and the first four actions. With a search it lists the matching
  threads, branches, history, screens and actions, at most five in each group. Each
  group matches as its own tab does.

A search that matches nothing says so, for the open tab, and offers to clear
the search. While a tab's first read runs, the tab draws its rows as
placeholders. A palette that opens again lists the last answer at once, and its
read updates the rows in place, also after a move to another branch. Each
project has its own answers, which last until the reader leaves the pages of
projects, signs out or loads the page again. A failed read shows the failure and Try
again, as every viewer panel does, also in place of an earlier answer.

## Current Row

The Current row of the Threads tab is the thread of the shown address, or the
reference whose own address the reader is at when it has no thread. A project
address shows the default branch, so that row is Current. At one commit of a
reference, or at a build of it, no row says Current, and the row is a link to
its own address. Decision: the row leads back to the thread, because a row that
only closed the panel would leave the reader on the commit.

## Search And Keys

The palette's search is a combobox whose popup is a listbox of the rows, named
by the open tab. Each group of rows in it is a group named by its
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

## Related Docs

- [Viewer chrome](./viewer-chrome.md)
- [Threads](./threads.md)
- [Viewer address state](./viewer-address-state.md)
- [Product mockups: viewer](./product-mockups-viewer.md)
