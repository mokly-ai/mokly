# Viewer Chrome: Threads

This is the threads sub-contract of [Viewer chrome](./viewer-chrome.md): the
Threads panel in the viewer's left panel, the menu of a thread, and the
address and the pill of a thread. [Threads](./threads.md) owns the threads.
The local npm viewer shows no threads.

## The Panel

- The Threads panel stands above the catalogue in the viewer's left panel, in
  the `railStart` slot. A stage with no catalogue shows the panel alone.
- The first row is the project's default branch, which has no menu. A press on
  it opens the branch's address.
- Then come the active threads, the newest activity first. Each row shows the
  avatar of the person who made the thread, its title, and the time since its
  newest activity. While the thread works, the working glyph takes the place
  of the time, and a screen reader hears "Claude is working".
- The row's tooltip gives the title and the branch.
- A press on a row opens the thread's address.
- The row of the shown branch is the current page, at a thread's address, a
  branch's address, a pull request's address and the project's address, which
  shows the branch that its
  [resolution](./viewer-address-state.md#entry-and-resolution) gives. An
  archived thread and a branch with no thread, other than the default branch,
  have no current row.
- A press on the current row does nothing, so the reader keeps the screen and
  the stage does not load again. At the address of one commit, publication or
  build, the press opens the row's address, which leads back to the branch.
- The panel shows for a reader with [member access](./agent-sessions.md#roles).
  A public reader has the catalogue alone. A project with no linked
  repository has no panel, because it can have no thread.
- The panel has a + named "New thread" at its head, which opens the
  [New thread box](./viewer-chrome-new-thread.md).
- While the list loads, the panel shows the default branch and one placeholder
  row. After a failed read, it shows the default branch, then "Threads
  couldn’t load" with Try again.
- The panel shows after the project read.

## The Slider

- A separator named "Resize threads" stands between the threads and the
  catalogue. The panel takes the height of its rows, at most half of the left
  panel, until the reader moves the separator. Each part scrolls on its own.
- The separator leaves each part at least three rows high. A panel with fewer
  threads can be as low as its rows. A double-click gives the panel the height
  of its rows again.
- The separator follows the keys, the double-click and the grip of the
  [separator of Layers](../mokly-viewer-layers-layout.md).
- A phone has no separator. Its sheet holds the threads and then the
  catalogue. On a stage with no catalogue, the pill opens the threads there.

## The Menu

- Each thread's row has a menu named "More for {title}", with Rename, Change
  branch and Archive. A phone shows it on the open thread's row only, as a
  bottom sheet. Reason: a touch reader has no hover.
- The menu shows only to an owner, an admin or a member. A reviewer sees every
  thread and opens each one.
- Rename puts the title's field in the row. Enter keeps the new title, and so
  does a press elsewhere. Escape keeps the old one, and so does a blank field.
- Change branch opens the project's branches, with a search and the thread's
  own branch checked. A branch of another thread says "In {title}" and cannot
  be picked. The list has no default branch.
- Archive takes the thread out of the panel at once. An open thread stays on
  the stage.
- A refused write brings the row back and shows its cause by the
  [Write failure](./folio-chrome.md#compositions) rule.

## The Address And The Pill

- A thread's address is `/:workspace/:project/threads/<short ID>`, in the form
  of [Viewer paths](./viewer-paths.md). It shows what the address of the
  thread's branch shows, and it keeps the thread's address when the thread
  changes its branch. An unknown short ID shows the page for an address that
  does not exist.
- The address of an archived thread shows its branch and restores nothing.
- The addresses of branches and pull requests stay.
- The pill shows the title of the thread and its branch. At a pull request's
  address, the pill shows the thread's title and the pull request's number.
  With no thread, the pill names the branch or the pull request.
- The pill of a thread shows no short SHA. Its tooltip and
  [History](./viewer-history.md) give the commit.
- The pill opens the [Threads tab](./viewer-chrome-palette.md#tabs) of the
  command palette.
- On a private project, Share copies the thread's address. On a public
  project, it copies the address of the thread's branch, because a public
  reader reads no thread.
