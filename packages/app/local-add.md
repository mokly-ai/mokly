# Local Mode: The First Run And The Add

This page is part of the [local mode guide](./local-mode.md) of the
[App package](./README.md). It covers `/local` exactly in the desktop app: the
first run and the steps of the add of a repository.
[Desktop local mode: Start And Add](../../docs/protocol/cloud/desktop-local-start.md)
holds the rules. The [Key Code](./local-mode.md#key-code) of the local mode
guide names the files.

`LocalIndex` shows the step of an add that the address names. With no step, it
calls `localIndexStart`. With a repository, it opens the last checkout, or else
the main worktree of the first repository. It does not wait for the session
read. With no repository, a signed-in app goes to `/dashboard`, and any other
app shows the first run after the session read answers.

`FirstRunScreen` draws the first run and each step of an add in the account
panel. The panel's header names the reader while signed in, the identity's
waiting form while the session read runs, and nobody otherwise. Each step
names its folder from `~`.

`useAddFlow` runs an add from the first run, from Repositories, and from the
Projects footer. **Choose folder** opens the folder dialog, **Try again** reads
the same folder again, and **Open** adds the repository. Each call waits until
the call before it answered. `afterRead` and `afterAdd` decide what comes next:

- A cancelled dialog changes nothing.
- One configuration, or a repository that the app already keeps, adds the
  repository at once.
- Several configurations lead to the configuration step, with the first
  chosen. No configuration, a folder in no Git repository, and a folder that
  the app could not read each lead to their own step.
- An added repository opens the checkout of the chosen folder, or else its
  main worktree, in place of the step.
- A refused add keeps the configuration step with the sent path, and the
  write-failure fragment stands above **Open** with no reference.

Each step that a dialog leads to takes one history entry at `/local?add={key}`,
so Back returns to the step before. The `add` key is in the query that the app
owns, so the address owner hears each move between two steps, and a replace by
the router keeps the key. At a local address, `add-history.ts` writes the
step's address with `writeAddress`. From another page, such as Projects, the
router pushes it. A read again and an add change the step that the address
names, or push one when the address names none. The steps live in the local
store for the life of the page, by key. Each key starts with a random part of
the page load, so a reload ends the add: a key that names no stored step shows
what `/local` shows with no step. The configuration step keeps the Config path
value in its step, so each folder keeps its own value across Back and Forward.
