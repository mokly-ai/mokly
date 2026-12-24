# Viewer Chrome: Project List

This is the project list sub-contract of
[Viewer chrome](./viewer-chrome.md#slot-inventory): how the Projects panel has
its list when it opens.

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
- [Viewer chrome: command palette](./viewer-chrome-palette.md)
