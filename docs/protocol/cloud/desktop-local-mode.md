# Desktop Local Mode

Status: The screens of the local viewer are not built. Milestone 7 of the desktop local mode plan (`plans/desktop-local-mode.md#milestone-7-local-viewer-screens`) builds them. The idle stop does not wait for a running turn yet, until the idle stop item (`plans/follow-ups/desktop-idle-stop-ignores-running-turns.md`) adds it. Adding a submodule or a work tree with a separate Git folder saves the Git folder, until the submodule item (`plans/follow-ups/desktop-submodule-saves-git-folder.md`) saves the work tree. With Git before 2.36, a line feed in the path of a linked checkout can list a wrong folder, until the worktree rows item (`plans/follow-ups/desktop-worktree-rows-check-git-records.md`) checks each row. **Try again** does nothing while a host that the shell stops still closes, until the retry item (`plans/follow-ups/desktop-retry-during-host-stop.md`) starts the host after the close.

This is the local mode sub-contract of
[Desktop application](./desktop-app.md#local-mode): the repositories that the
reader adds, their checkouts, the host of each checkout, and the local viewer.
[Agent sessions: local](./agent-sessions-local.md) owns the sessions of a
checkout. [Desktop bundle](./desktop-bundle.md#local-mode) owns the bridge and
the page policy.

## Repositories

The reader adds one folder of a repository. The app lists the checkouts of
that repository from `git worktree list --porcelain`, the main worktree first,
so the worktrees that other tools made show too. The app names a repository by
the name of its folder. The shell keeps the added repositories across
restarts, in the order of adding. Two folders of one repository add one
repository, its main worktree. The checkout list leaves out a bare entry and
an entry whose folder does not exist.

Decision: the reader adds the repository, and the app lists its checkouts.
A pick of each folder by hand, and a watch of the folders of other tools, were
rejected.

Reading a folder runs no program that the folder holds or that its Git
settings name, except as the accepted risk below says. It reads the repository
of that folder only. No variable that the app inherits changes what a read
finds, except the variables that locate the reader's own Git settings files.
Decision: only opening a checkout runs its code, because a reader can pick a
folder of unknown origin, such as an extracted archive. A rule that picking a
folder trusts it was rejected for that reason.

Each read runs the system Git. For each read, the app sets named Git settings
and passes Git only named variables, so that Git starts no program of the
folder. Accepted risk: a Git setting or variable that the app does not guard
yet can still make a read start a program of a folder that the reader picks.
Each such case that someone finds is a defect, and its fix adds a guard.
Decision 10 A of the desktop local mode plan
(`plans/desktop-local-mode.md#10-folder-reads-of-the-desktop-a`), by Cal on
2026-12-17: the app keeps the system Git and its guards, with this risk
accepted, because the guards cost nothing now. Rejected, each as a large
change: a Git folder that the app makes, a reader of the `.git` files in
TypeScript, Git inside the app, and a native Git library in a helper. The
TypeScript reader also adds a new rejection, and the last two also add a
native artifact. Also rejected: plain files at the add step and Git at the
open step.

The app finds the configurations of a repository with `git ls-files`. With one
configuration, the app uses it. With more than one, the reader picks one in the
Config path field of the create-project step. With none, the app says "Add a
Mokly configuration", with **Try again** and **Choose another folder**. The
configurations come with the shallowest path first. Each repository keeps one
configuration path, and every checkout uses it. When the reader adds a
repository that the shell already keeps, the repository keeps its
configuration path.

A cancelled folder dialog changes nothing. With one configuration, the app adds
the repository at once. A folder of a repository that the shell already keeps
opens its checkout at once, because the repository keeps its configuration path.
After an add, the app opens the checkout of the chosen folder. When no checkout
holds that folder, the app opens the main worktree.

A folder in no Git repository gets "Choose a folder in a Git repository" in the
place of the configuration step. The panel names the folder and offers
**Choose another folder**. Decision: this answer takes the place of the
configuration step, as the answers of the other folder reads do. A line under
the action that opened the folder dialog was rejected, because it answers in
another place. Opening the dialog again with no text was rejected, because it
does not say why.

When the app cannot read the folder, it says "Mokly couldn’t read this
folder", with **Try again** and **Choose another folder**. **Try again** reads
the same folder again, or opens the folder dialog when the app has no folder to
read. When the app cannot save the repository, the configuration step shows the
chosen configuration, and "Mokly couldn’t add this repository." stands above
**Open**, which adds the repository again. This failure shows no reference,
because Mokly did not answer.

The repository control of the bar opens the Repositories panel, as the cloud's
project control opens Projects. The panel lists each added repository with its
folder, marks the current one, and offers **Add repository**. On the compact
bar, **More** holds a repository row in place of the project row, and the row
opens Repositories.

The row of the current repository says Current. The row of another repository
opens the checkout of that repository that the window showed last, or else its
main worktree. A repository with no checkout has a row that opens nothing.
Signed in, **More** holds the repository row and the account rows. Signed out,
it holds the repository row and **Sign in**. While the session read runs, and
after it fails, **More** holds the repository row only.

With no repository, a signed-out app opens on the account panel, titled "Add a
repository", with **Choose folder** and **Sign in**. A signed-in app with no
repository opens on Projects, whose footer offers **Add repository**. In the
desktop app, the footer of Projects always offers **Add repository**.

The account panel of an add names the signed-in reader, as the other account
pages do. While the session read runs, it shows the waiting form of the
identity. Signed out, and after the session read fails, it shows no identity.

## Opening The App

The window keeps its last place: the checkout or the cloud project that it
showed last. In the desktop app, `/dashboard` reads the added repositories
first. When the last place is a checkout of an added repository, `/dashboard`
opens that checkout. This start reads no session, so the app opens offline.

In every other case, `/dashboard` waits for the session read. Signed out, and
after the session read fails, it opens the main worktree of the first
repository. With no repository, it opens the first run. Signed in, it resolves
as [Resolution and fallbacks](./product-navigation.md#resolution-and-fallbacks)
says. With no repository, it opens Projects over the resolved viewer.

In the desktop app, `/local` with no further segment shows local mode's own
screens: the first run and the steps of an add. Each step of an add is a history
entry, so Back returns to the step before. With a repository and no step of an
add, `/local` opens the last checkout that the window showed. When no added
repository holds that checkout, `/local` opens the main worktree of the first
repository. Signed in, with no repository and no step of an add, `/local` goes
to `/dashboard`. In a browser, `/local` shows the app's not-found screen.

## Checkouts

A checkout is one worktree of an added repository. Its identity is the first
16 hex characters of the SHA-256 of the real path of its work tree root and
the configuration path, each followed by LF. The app opens a checkout at
[`/local/{checkoutId}`](./viewer-address-state.md#local-route).

Opening a checkout starts its host when the host is not running. Decision: no
Start action, because a host starts in a few seconds, so the action adds a
step and no information. Opening a checkout whose host is stopping starts its
host again after the stop.

No program outside the app opens a checkout, as
[Desktop application](./desktop-app.md#local-mode) says.

## The Host

The shell runs one [local host](../mokly-local-host.md) for each open
checkout:

- It starts the host from the first `node_modules/.bin/mokly` from the folder
  of the configuration upward, inside the checkout, never from `PATH`.
  Decision: the CLI of the checkout, because the Linux package installs the
  app itself as `mokly`, and the checkout pins its own version.
- It starts the host with the `PATH` of the reader's login shell, so that a
  Node of a version manager works. When the login shell fails, gives no
  `PATH` within 10 seconds, or gives a `PATH` with no absolute folder, the
  shell uses its own `PATH`.
- It passes the configuration, the desktop origin as the host origin, and a
  folder of the checkout under the shell's own data folder as `--state`. The
  record of the checkout stays across restarts.
- Its own pipe is the standard input of the host, so the host ends when the
  app ends in any way.
- It stops a host after 10 minutes in which the window does not show its
  checkout and no turn of it runs. It stops every host when the app quits.

The window shows a checkout while the address of its main frame is
`/local/{checkoutId}`, also while the window is hidden or minimized. A closed
window shows no checkout.

The version floor is the first `@mokly/mokly` release with the host command.
Before a start, the shell reads the version of the checkout's
`@mokly/mokly`. When the shell cannot read that version, it starts the host,
and the `hostVersion` of `hello` decides:

| State       | When                                                                         | The stage says                                |
| ----------- | ---------------------------------------------------------------------------- | --------------------------------------------- |
| CLI missing | The checkout has no `node_modules/.bin/mokly`                                | "Install Mokly in this checkout"              |
| CLI too old | Its version is below the floor                                               | "Update Mokly in this checkout"               |
| CLI too new | Its `hostVersion` is newer than the app knows                                | "Update the Mokly app", **Check for updates** |
| Starting    | The host starts, or serve is not ready                                       | "Starting Mokly"                              |
| Failed      | The host exits, or serve reports [`failed`](../mokly-local-host.md#protocol) | "Mokly couldn’t start", its message           |

CLI missing says "Run npm install in this checkout, then try again." CLI too
old names the floor and the checkout's version. A `hostVersion` older than the
app knows also shows CLI too old. **Try again** in the Failed state starts the
host again, or sends `start-serve` to a running host. **Try again** in the CLI
missing and CLI too old states checks the CLI again and starts the host.

An end of the host that the shell did not ask for is Failed. Before `hello`,
its message is the text that the host wrote to standard error. A host that
cannot start has the error of the operating system as its message. After
`hello`, an end has no message. An end that the shell asked for, at the idle
stop or at quit, is Stopped. The shell gives the state of every checkout's
host, not only of the open one, for the rows of the switcher.

## The Local Viewer

The local viewer is the ready viewer with local mode's content in its bar.
The bar holds the repository control in the project control's place, the
checkout pill, and the reader's avatar, or **Sign in** while the app is signed
out. The pill names the checkout's branch with the Local mark, or with
Starting or Stopped while its screens are not live. It shows no short SHA. The
bar has no History, no Share, no + of New branch and no check, because a
checkout has no publication and its sessions start on the Agent tab. The
compact bar keeps the pill and **More**. While the session read runs, the bar
ends with the waiting form of the avatar. After the session read fails, the bar
shows no identity.

The pill says "Local" with the Local mark while serve is ready. It says Starting
while the host starts or is stopped, or while serve starts or is stopped. It
says Stopped with the failed state's mark after the host or serve fails. It says
Stopped with the none state's mark in the three CLI states. The pill names the
branch of the running host, else the branch of the checkout, else the last
segment of the checkout's folder.

While the screens are not live, the stage shows the card of the host's state
under the same bar. [Viewer host](./viewer-host.md#local-screens) gives the
source of the screens and their Changes. The stage shows "Starting Mokly"
wherever the pill says Starting. A card's action shows a wait while it runs.

Each **Sign in** of local mode opens the approval page in the browser at once,
as **Continue in browser** of [Desktop sign-in](./desktop-sign-in.md#flow) does.
Its return is the current address. The window stays on its screen.

## The Switcher

The checkout pill opens the switcher. Its Local group lists each checkout of the
repository with its branch, Live, Starting or Stopped, and its folder. A row
says the pill's word for its host, with Live in place of the pill's Local. Only
the current checkout's row says Starting for a stopped host. The row of another
checkout says Stopped while its host is stopped. A Stopped row opens its
checkout, which starts its host. Decision: a row says Starting too, so that it
agrees with the pill. Two words were rejected, because a host that starts has no
true word among Live and Stopped.

A row with no branch shows its folder's last segment instead. A row shows the
home folder as `~`. The current checkout's row says Current and closes the
switcher. The search "Find a branch or checkout" filters every row.

The app matches a checkout to a project that the reader can read when the
checkout's `origin` remote names the project's repository, by the rules of
[repository identity](../mokly-upload-manifest.md#repository-and-revision-identity),
and the configuration path is the project's. The switcher then lists that
project's branches below the Local group. When more than one project
matches, the switcher lists the branches of the first match in the order of
the reader's project list. In their place it shows:

- while signed out, "Sign in to open this project’s published branches." with
  **Sign in**,
- while the app cannot reach Mokly, "You’re offline" with **Try again**,
- with no matched project, "Create a project to publish this repository’s
  branches." with **Create project**, which opens the create-project step,
- when Mokly answers the read of the session or of the projects with a
  failure, the cloud switcher's failure, "Branches couldn’t load", with the
  request reference and **Try again**, which repeats the read that failed.

While the app reads the session or the matching project, the switcher shows the
waiting groups of the cloud switcher below the Local group. **Create project**
opens the create-project step of the reader's first workspace. With no
workspace, it opens the create-workspace step.

The app cannot reach Mokly when its own read of the Mokly API gets no
response. The shell watches no network and sends no probe. Decision: the
app's own API read decides, because the switcher needs that read. A network
watch or a probe of the shell was rejected, because it can disagree with the
read.

## In A Browser

Local mode is not available in a browser, because a browser has no bridge.
The web app shows no Local group and no **Add repository**, and the local
route shows the app's not-found screen.
