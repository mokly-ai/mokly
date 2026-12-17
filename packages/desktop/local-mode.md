# Local Mode

This is the local mode guide for the [Desktop package](./README.md). Local
mode shows the live screens of a checkout on the reader's computer.
[Desktop local mode](../../docs/protocol/cloud/desktop-local-mode.md) holds
its rules.
[Desktop bundle](../../docs/protocol/cloud/desktop-bundle.md#local-mode)
holds the rules of the bridge.

## Repositories

The shell keeps the added repositories in `{userData}/repositories.json`, in
the order of adding. Each entry holds the
folder of the main worktree and one configuration path. The shell writes a
temporary file and then renames it. A damaged file reads as no repository,
with a warning, and the next add replaces it. An add of a repository that the
file holds keeps its configuration path.

## Checkouts and Configurations

The shell reads checkouts and configurations with Git.
`git worktree list --porcelain -z` gives the main worktree and the checkouts.
Git before 2.36 rejects `-z`, so the shell then reads the list without `-z`.
With that Git, a worktree folder whose path holds a line feed does not show.
`git ls-files` gives the `mokly.config.json` files of the chosen worktree, the
shallowest path first. The checkout list leaves out a bare entry and an entry
whose folder does not exist.

## Login Shell PATH

The shell reads the `PATH` of the login shell once in each app run, at its
first use. It runs the login shell detached from the terminal, and reads the
`PATH` between two random markers. When the login shell fails, or gives no
`PATH` within 10 seconds, the shell uses its own `PATH`. Git and every host
use this `PATH`.

## Host CLI

Before a host start, the shell looks for `node_modules/.bin/mokly` from the
folder of the configuration upward, and it stops at the checkout root. Beside
the first executable, it reads the version of `node_modules/@mokly/mokly`. A
version below the floor, `0.31.0`, gives CLI too old. When the shell cannot
read the version, it starts the host, and `hello` decides.

## Hosts

The shell starts one `mokly host` for each opened checkout, with `--config`,
`--host-origin mokly-app://desktop` and `--state {userData}/hosts/{checkoutId}`.
The host runs in the checkout folder, with the `PATH` of the login shell and
without `MOKLY_LIFELINE`. The shell follows the lines of the host and gives
the state of every checkout's host. An unreadable line, a line above 16 MiB
and an error answer each log a diagnostic, such as `HOST_INVALID_REQUEST` or
`HOST_UNKNOWN_REQUEST`.

| State         | When                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------- |
| `stopped`     | No host ran in this app run, or the shell stopped the host at the idle stop or at quit            |
| `starting`    | The shell looks for the CLI, or the host started and did not write `hello` yet                    |
| `cli-missing` | The checkout has no `node_modules/.bin/mokly`                                                     |
| `cli-old`     | The version is below the floor, or `hello` gives an older `hostVersion`                           |
| `cli-new`     | `hello` gives a newer `hostVersion`                                                               |
| `running`     | The host wrote `hello`. The state holds the CLI version, the serve state and the branch           |
| `failed`      | The host ended without a stop of the shell, its first line was not `hello`, or it could not start |

A `failed` state holds the standard error of the host before `hello`, the
error of the operating system, or no message. The shell ends the standard
input of a host after 10 minutes in which the window does not show its
checkout. When the host still runs, it sends `SIGTERM` 10 seconds later, and
then `SIGKILL` after 10 more seconds. The window shows a checkout while its
main frame is on `/local/{checkoutId}`, also while it is hidden or minimized.
At quit, the shell ends the standard input of every host, sends no signal,
and waits for each host to close.

## The Local Bridge

The preload script gives `window.moklyDesktop` to the main frame on
`mokly-app://desktop` only. Each `desktop-local:` IPC handler also refuses a
call from another frame. [`src/local-bridge.d.ts`](./src/local-bridge.d.ts)
declares the bridge and its result types for the app. Each method gives a
value, not a thrown error. A failed operation gives a fallback value, such as
`unavailable` or null, and the main process logs a diagnostic.

- `repositories()` gives the home folder and the repositories. Each
  repository holds its folder, name, configuration path and checkouts. Each
  checkout holds its ID, folder, branch and host state. A failed read gives
  no repository.
- `chooseFolder()` opens the folder dialog. It gives `cancelled`,
  `not-repository`, or `read` with the main worktree, the name and the
  configurations.
- `readFolder(folder)` reads a folder that the reader chose in this app run,
  or the folder of an added repository. Another folder gives
  `invalid-arguments`.
- `addRepository(folder, configPath)` gives `added` with the repository and
  the ID of the chosen folder's checkout, or `configuration-missing` with the
  current configurations. It can also give `not-repository` or
  `invalid-arguments`.
- `open(checkoutId)` gives the current state of a starting host, or of a
  running host whose stop has not begun. When the stop of a running host has
  begun, it waits for the end and starts the host again. In each other state,
  it checks the CLI again and starts the host.
- `retry(checkoutId)` is **Try again** of each stage card. It sends
  `start-serve` to a running host whose serve failed or stopped. In the
  failed and CLI states, it checks the CLI again and starts the host.
- `checkForUpdates()` starts the update check and gives `true`, or gives
  `false` when the updater is off.
- `onHostState(listener)` calls the listener with the checkout ID and the new
  state at each change. It returns its unsubscribe function.

`open` and `retry` give null for an unknown checkout. A folder method gives
`unavailable` when its operation fails. Subscribe with `onHostState` before
you read `repositories()`, so that the page misses no change.
