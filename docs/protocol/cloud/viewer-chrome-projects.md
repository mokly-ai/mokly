# Viewer Chrome: Projects

This is the projects sub-contract of
[Viewer chrome](./viewer-chrome.md#slot-inventory): the search and the keys of
the Projects panel, and how the panel has its list when it opens.

## Search And Keys

The project trigger, the project's row in **More**, Switch project in the
[command palette](./viewer-chrome-palette.md#tabs) and
[Shift+P](./viewer-host.md#host-keys) open the panel.

A search named “Find a project” leads the panel in its bar, in place of the
visible title. It has the keys, the focus, the active row and the key strip of
the [switcher's search](./viewer-chrome-switcher.md#search-and-keys), over the
projects of every workspace. The active row starts on the project that the
reader is in, which says Current.

- The search finds projects by their names, and ignores case. It leaves out
  each workspace that it finds no project in.
- A search that matches nothing says so and offers to clear the search. Create
  project and Create workspace stay.
- Without a search, a workspace with no project keeps its group and says so.
- The search is disabled until the list was read.

The rows are the options of one listbox, named “Projects”, with a group for
each workspace. Workspace settings stands outside the listbox, and Tab reaches
it. Decision: the panel keeps its own search and is not a tab of the command
palette, because it also administers workspaces and creates the next project
(Cal, 2026-12-24).

## Background Reads

The app keeps the list of a signed-in reader current in the background, so the
Projects panel opens with it and draws no wait. The app reads the list at each
of these times:

- The reader enters the pages of projects.
- The list of a visible tab is 5 minutes old, or a tab becomes visible with a
  list that old.
- The panel opens.
- A write in the app changes the list, such as a new project name.

Each later read updates the rows in place. A later read that fails keeps the
list. The panel draws its wait only when it opens before the first read ends.
It draws the failure and Try again only when no list was read yet.

The list lasts until the reader leaves the pages of projects, signs out or
loads the page again. Decision: the list stays in memory and is not stored on
the device, because it can name private projects.

## Related Docs

- [Viewer chrome](./viewer-chrome.md)
- [Viewer chrome: switcher](./viewer-chrome-switcher.md)
- [Viewer host](./viewer-host.md)
- [Viewer chrome: command palette](./viewer-chrome-palette.md)
