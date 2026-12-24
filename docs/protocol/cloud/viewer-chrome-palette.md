# Viewer Chrome: Command Palette

Status: The blocked-cookie state of the Screens tab still offers **Open catalogue in a new tab**, as the stage card does, until the blocked-cookie message item (`plans/follow-ups/blocked-cookie-message-has-no-words.md`) gives both their words. History still lists publications and builds, until Milestone 9 of the commit-keyed viewer plan (`plans/commit-keyed-viewer.md#milestone-9-history-as-commits-viewer`) in `mokly-ai/mokly-cloud`.

This is the command palette sub-contract of
[Viewer chrome](./viewer-chrome.md#chrome-and-publication-identity): one
search over the branches, the history, the screens and the actions of the
viewer, in tabs.

## Opening

The palette is one panel of the viewer. Its tabs are All, Branches, History,
Screens and Actions, in this order. Each tab is a `panel` value of the
[viewer address](./viewer-address-state.md#panels-settings-and-history):

| Tab      | `panel`    | Opened by                                                                               |
| -------- | ---------- | --------------------------------------------------------------------------------------- |
| All      | `search`   | ⌘K, Ctrl+K and `/`                                                                      |
| Branches | `switcher` | The publication pill, Choose another branch and Shift+B when the pill names a reference |
| History  | `history`  | The History control and Shift+H                                                         |
| Screens  | `screens`  | Its tab                                                                                 |
| Actions  | `actions`  | Its tab                                                                                 |

The viewer takes ⌘K, Ctrl+K and `/` where the package hears them, on its
embedded root and from a canvas frame, through
[`onSearchKey`](../mokly-viewer-api.md). The catalogue's
[own search](../mokly-shell-design-search.md) stays in the catalogue and
filters it. It names no key, because the keys open the palette.
Slash follows the [Single-key shortcuts switch](../mokly-shell-keys.md#off-switch).
The catalogue's search field also hides its key hint while the keys open the palette.

Decision: the palette replaces the switcher and History panels, so the pill
and History open its tabs and their old addresses stay valid. A separate
palette beside the two panels would give two lists of the same branches.

## Frame

The panel is named Search. On a pointer surface it is a 620px card near the
top of the viewer, with a fixed height so that a change of tab does not move
it. On a compact surface it is the bottom sheet of every viewer panel. The bar
holds the search field and Close. The tabs follow the bar, as a navigation
named “Search in”, and each tab is a link to its address. The open tab is the
current page. The key strip of the
[switcher](./viewer-chrome-switcher.md#search-and-keys) ends a pointer
surface's card, on every tab.

The search is shared by every tab. A change of tab keeps the typed text, and
the field of the new tab takes the focus on a pointer surface. Each tab's
field names what it searches as its placeholder: All searches branches,
history, screens and actions.

## Tabs

Each tab lists its rows as the options of one listbox, in groups, with the
switcher's [search and keys](./viewer-chrome-switcher.md#search-and-keys).

- **Branches** is the switcher: branches with the default first, then pull
  requests, with the states, the empty project, the capped list and the
  failure that [Viewer chrome](./viewer-chrome.md#chrome-and-publication-identity)
  gives.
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
- **Actions** lists the viewer's actions in three groups. This branch: New
  branch, Share, Copy link, and Show changes only or Show all screens. Project:
  Switch project and Settings. Account: the theme switch, Docs, Changelog,
  [Send feedback](./feedback.md) and Sign out, or Sign in for a [reader who is
  not signed in](./viewer-chrome-account.md#signed-out-readers), who has no
  Project actions and no Send feedback. Send feedback has no other control.
  Every other action shows only where the viewer offers the same control, and
  it does what that control does: Copy link shows where Share shows, and it
  copies the link that Share shows. Each action closes the palette, or opens
  its panel or dialog in the palette's place.
- **All** lists a few rows of each other tab. With an empty search it lists
  the five branches with the newest activity, the first five changed
  screens and the first four actions. With a search it lists the matching
  branches, history, screens and actions, at most five in each group. Each
  group matches as its own tab does.

A search that matches nothing says so, for the open tab, and offers to clear
the search. While a tab's first read runs, the tab draws its rows as
placeholders. A palette that opens again lists the last answer at once, and its
read updates the rows in place, also after a move to another branch. Each
project has its own answers, which last until the reader leaves the pages of
projects, signs out or loads the page again. A failed read shows the failure and Try
again, as every viewer panel does, also in place of an earlier answer.

## Related Docs

- [Viewer chrome](./viewer-chrome.md)
- [Viewer chrome: switcher](./viewer-chrome-switcher.md)
- [Viewer address state](./viewer-address-state.md)
- [Product mockups: viewer](./product-mockups-viewer.md)
