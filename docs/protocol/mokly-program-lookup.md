# Program Lookup

Status: The command does not find `codex` yet. Milestone 3 (`plans/codex-sessions.md#milestone-3-connect-offers-codex`) of the Codex sessions plan of the private repository `mokly-ai/mokly-cloud` adds `codex` to the programs that Mokly finds by this rule.

This page gives the one rule by which Mokly finds each program that it starts
by name.

## Programs

- Git, for Serve, build and publish, under the
  [Git command runtime](./mokly-git.md).
- The browser opener of the `o` key and of `serve --open`: `open` on macOS,
  `xdg-open` on Linux, and `cmd.exe` on Windows.
- Node, for the render sidecars and for the probes and installs of
  [base dependencies](./mokly-base-dependencies.md).
- The package managers `npm`, `pnpm` and `yarn` of a
  [base install](./mokly-base-install-processes.md#manager-executables).
- `claude` and `codex`, for the
  [agent programs](./mokly-connect-agents.md#agent-programs) of
  `mokly connect`.
- `gh`, for the `gh` wrapper of the agent processes of `mokly connect`, as
  [Runner Helpers](./mokly-connect-agents.md#runner-helpers) says.

## Lookup

Mokly finds a program only on the absolute entries of `PATH`, in their order.
It skips each relative or empty entry. It searches the `PATH` of the `mokly`
process. For Git, it searches the `PATH` that the Git child gets.

On Linux and macOS, the program is the first regular file of that name that
the process may execute. On Windows, Mokly adds `.exe` to a name with no
extension. On Windows, a package manager is the first file of its name with an
extension of `PATHEXT`, in the order of that list. When `PATHEXT` is unset, the
list is `.COM;.EXE;.BAT;.CMD`.

`MOKLY_NODE_EXECUTABLE` can name Node. A value with a folder part is a path. A
relative path resolves against the current folder of the `mokly` process. A
path names the program file itself, so on Windows it ends in `.exe`. A
value with no folder part is a name, which Mokly finds by this rule. Without
the variable, Mokly finds `node` by this rule. Node has no other fallback.

## Missing Program

When no absolute entry holds the program, its start fails as the start of a
missing program does. Each command then reports its normal error:

- A Git command fails with `git-failed`.
- The browser opener prints its launch warning, and Serve continues.
- A sidecar start fails with
  `[mokly-sidecar/sidecar-unavailable] node is unavailable`.
- A probe or an install gives its command-unavailable result.
- `mokly connect` offers no `claude`, or no `codex`, whichever is missing.
- `mokly connect` gives its agent processes no `gh` wrapper, and warns
  nothing.

## Decision

Decision: Mokly skips relative and empty entries, because such an entry
resolves in the current folder of the `mokly` process or of the child, which
can be the work tree. A file of the branch would then run as the user, for
example a `git` that gets `MOKLY_TOKEN` in publish. Rejected: the search of the
operating system, because it follows every entry. The rule keeps each absolute
entry, so Mokly still finds a program in an absolute `node_modules/.bin` folder
that `npm run` or `npx` puts first on `PATH`.
