# Local Mode: The First Run And The Add

This page is part of the [local mode guide](./local-mode.md) of the
[App package](./README.md). It covers `/local` exactly in the desktop app: the
first run and the steps of the add of a repository.
[Desktop local mode: Start And Add](../../docs/protocol/cloud/desktop-local-start.md)
holds the rules. The [Key Code](./local-mode.md#key-code) of the local mode
guide names the files.

`LocalIndex` shows the step of an add that the address names. With no step, it
calls `localIndexStart`. It opens the last checkout, or else the first
checkout of the first repository that lists one, which is that repository's
main worktree. It does not wait for the session read. A repository whose
folder Git cannot read lists no checkout. With nothing to open, a signed-in
app goes to `/dashboard`, and any other app shows the first run after the
session read answers.

`FirstRunScreen` draws the first run and each step of an add in the account
panel. The panel's header names the reader while signed in, the identity's
waiting form while the session read runs, and nobody otherwise. A step writes
its folder from `~`. The reading step names the folder that it reads, the
configuration step its repository's folder, the step of no configuration the
picked folder in its sentence, and the step of a folder in no Git repository
the picked folder. The step of a folder that the app could not read names no
folder.

`useAddFlow` runs an add from the first run, from Repositories, and from the
Projects footer. **Choose folder** opens the folder dialog. **Try again** reads
the step's folder again, or opens the folder dialog when the step has no
folder. **Open** adds the repository. Each mounted add flow keeps its own busy
flag, so within one screen each call waits until the call before it answered.
Two screens can each run a call at once. `afterRead` and `afterAdd` decide what
comes next:

- A cancelled dialog changes nothing.
- One configuration, or a repository that the app already keeps, adds the
  repository at once.
- Several configurations lead to the configuration step, with the first
  chosen. No configuration, a folder in no Git repository, and a folder that
  the app could not read each lead to their own step.
- An added repository opens the checkout of the chosen folder, or else its
  main worktree, in place of the step.
- The configuration step draws the Config path select of the create-project
  step, with every found path and then Custom path, and keeps the select's
  `ConfigPathState` of `src/screens/account/config-path.ts` in its `field`.
  **Open** sends the path that it holds, through `heldConfigPath`: a found
  path exactly, the Custom path field's text without its outer spaces. The
  error check and the empty check of **Open** read the same path.
- A refused add keeps the configuration step with the path that its select
  held, and the step's `refusal` holds the cause. When the app could not save the repository,
  the write-failure fragment stands above **Open** with no reference.
- When the checkout does not track the sent path, the step takes the
  configurations that the shell found, and none leads to the step of no
  configuration. `refoundConfigPaths` keeps the sent path in the select when
  the shell still finds it, and else moves it to the Custom path field. While
  Config path holds the sent path, the control that holds it says "Choose a
  mokly.config.json that Git tracks in this checkout." An edit or another
  choice removes the error, because Config path then holds another path.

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
select's state in its step, so each folder keeps its own choice across Back and
Forward.
