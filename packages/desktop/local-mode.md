# Local Mode

This is the local mode guide for the [Desktop package](./README.md). For
local mode, the shell keeps the repositories that the reader adds, reads their
checkouts and configurations with Git, starts and stops one `mokly host` for
each opened checkout, and gives the page the `window.moklyDesktop` bridge.
[Desktop application](../../docs/protocol/cloud/desktop-app.md#local-mode)
says what local mode shows.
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

The shell reads checkouts and configurations with Git. Each read runs the
first executable `git` file in an absolute folder of the login `PATH`. A
relative folder of the login `PATH` is left out, because it would name a folder
relative to the picked folder. Each read gets only these environment
variables:

- `PATH`, with the absolute folders of the login `PATH`.
- `LC_ALL=C`, `GIT_NO_LAZY_FETCH=1` and `GIT_ALLOW_PROTOCOL=:`.
- `HOME`, `XDG_CONFIG_HOME`, `GIT_CONFIG_GLOBAL` and `GIT_CONFIG_SYSTEM` of
  the app, each only when its value is an absolute path.
- `GIT_CONFIG_NOSYSTEM` of the app, unchanged.
- `LD_LIBRARY_PATH` of the app with its absolute folders only, split on colons
  and semicolons as the Linux loader does. A value with no absolute folder is
  left out.

The read also runs with `core.fsmonitor=false`. So no monitor hook, no lazy
fetch and no transport runs.
[Desktop local mode](../../docs/protocol/cloud/desktop-local-mode.md#repositories)
gives the rule that these guards keep, and its accepted risk.

`git worktree list --porcelain -z` gives the main worktree and the checkouts.
Git before 2.36 rejects `-z`, so the shell then reads the list without `-z`.
It then reads `git rev-parse --git-common-dir` in the same folder, takes the
real path of that folder, and removes a final `.git` folder name. The result
replaces the folder of the main worktree, as Git itself computes it, so the
main worktree is exact also when its path holds a line feed. When the real
path cannot be read, the first row stays as Git gave it. With that Git, a
linked worktree whose path holds a line feed can show at a wrong folder, or
not show.
`git ls-files` gives the `mokly.config.json` files of the chosen worktree, the
shallowest path first. The checkout list leaves out a bare entry and an entry
whose folder does not exist.

## Repository Origin

The bridge gives each checkout its `origin`: the host, owner and name of the
`origin` remote of that checkout, or null. The main process runs
`git remote get-url -- origin` in the folder of each checkout, with the same
Git launcher as the other reads. Git reads settings for each worktree, so a
linked checkout can have its own `origin`, for example through
`config.worktree` with `extensions.worktreeConfig`. The reads of the checkouts
of one repository start together. The shell reads the origin of each checkout
in each `repositories()` answer and in the `added` answer of
`addRepository()`. The host start does not read it.

- Git status 2, which means that the checkout has no `origin` remote, gives
  null with no diagnostic.
- Another failure, or an output that is not exactly one line, gives null and
  the diagnostic `GIT_ORIGIN_READ_FAILED`.
- [`src/remote-identity.ts`](./src/remote-identity.ts) normalizes the URL with
  the rules of `Repository::remote` of `mokly-model`: an `https`, `http` or
  `ssh` URL, or the `host:path` form of SSH. It drops the user, the password
  and the port, writes the host in lowercase, and removes a final `.git`. A
  URL that the rules refuse gives null.
- An address that Git reads as a local path gives null, also where
  `Repository::remote` gives an identity. Git reads the `host:path` form only
  when no `/` comes before the first `:`, so `github.com/team:catalogue` is a
  local path.

The page never gets the raw URL, because it can hold credentials.

## Login Shell PATH

The shell reads the `PATH` of the login shell once in each app run, at its
first use. It starts the login shell detached from the terminal, in the
login convention: the `argv0` is `-` and the base name of the shell, such as
`-zsh`, and the arguments are `-i`, `-c` and one command. That command runs
`/bin/sh` with a script that prints the `PATH` between two random markers, so
the read does not depend on the syntax of the login shell. A marked value with no absolute folder,
such as an empty value, `.` or the literal `$PATH`, counts as missing. When
the login shell fails, gives no `PATH` within 10 seconds, or gives a `PATH`
with no absolute folder, the shell warns `LOGIN_PATH_UNAVAILABLE` and uses its
own `PATH`. A `PATH` with absolute and relative folders goes to each host
unchanged. Git uses only its absolute folders.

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
error of the operating system, or no message.

Each host starts in its own process group. Each stop signal goes to that
group, so it also reaches the native host behind the npm launcher. The
signals go on until the streams of the host close, also after the launcher
exits.

- Idle stop: the idle time of a host counts from its spawn, also before
  `hello`, until its stop begins or its streams close. After 10 minutes in
  which the window does not show its checkout, the shell ends the standard
  input of the host. It sends `SIGTERM` to the group 10 seconds later, and
  `SIGKILL` 10 seconds after that.
- Quit: the shell ends the standard input of every host. For each host that
  is still open, it sends `SIGTERM` to the group after 2 seconds and
  `SIGKILL` after 4 seconds, inside the 5-second quit limit. The host counts a
  signal more than one second after the end of its input as a second signal,
  so it ends its agents and serve at once. A quit during an idle stop moves
  that host to the quit times. The idle stop and the quit both give Stopped.
- Launcher exit: when the launcher exits without a stop of the shell and the
  streams stay open, the shell ends the standard input and stops the group
  with the idle times. This end gives Failed.

The window shows a checkout while the path of its main frame is exactly
`/local/{checkoutId}`, also while the window is hidden or minimized. The shell
reads the path with `localCheckoutId` of the app's
[local path module](../app/src/navigation/local-path.ts), which the build
compiles into the shell's bundle. So the shell and the app route read the
address in one way. A descendant path, such as `/local/{checkoutId}/screens`,
shows no checkout, so it does not keep the host from the idle stop.

## The Local Bridge

The preload script gives `window.moklyDesktop` to the main frame on
`mokly-app://desktop` only. Each `desktop-local:` IPC handler also refuses a
call from another frame. [`src/local-bridge.d.ts`](./src/local-bridge.d.ts)
declares the bridge and its result types for the app. Each method gives a
value, not a thrown error. A failed operation gives a fallback value, such as
`unavailable` or null, and the main process logs a diagnostic. Each method
uses the IPC channel `desktop-local:{method}`, such as
`desktop-local:readFolder`, and the host states come on
`desktop-local:host-state`.

- `repositories()` gives the home folder and the repositories. Each
  repository holds its folder, name, configuration path and checkouts. Each
  checkout holds its ID, folder, branch, [origin](#repository-origin) and host
  state. A failed read gives no repository.
- `chooseFolder()` opens the folder dialog. It gives `cancelled`,
  `not-repository`, or `read` with the main worktree, the name and the
  configurations.
- `readFolder(folder)` reads a folder that the reader chose in this app run,
  or the folder of an added repository. Another folder gives
  `invalid-arguments`.
- `addRepository(folder, configPath)` gives `added` with the repository, the
  origin of each checkout included, and the ID of the chosen folder's
  checkout. For a repository that the store already keeps, it uses the saved
  configuration path and checks no configuration, because a worktree of an
  older branch can lack that file. For a new repository, it gives
  `configuration-missing` with the current configurations when the folder
  lacks `configPath`. It can also give `not-repository` or
  `invalid-arguments`.
- `open(checkoutId)` shares a start in progress. It gives the state of a host
  whose process runs and whose stop has not begun. In every other case, it
  waits for the old process to close, checks the CLI again and starts the
  host.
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
