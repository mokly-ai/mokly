# Base Install Processes

Status: Follow-up work remains in the macOS mid-walk orphan item (`plans/follow-ups/macos-stop-mid-walk-orphans.md`).

This page defines how Mokly runs the package managers of a
[base dependency install](./mokly-base-dependencies.md#installation-and-bundle-settings):
the environment that each manager starts from, the executables, the bounds,
and the stops. [Base preparation](./mokly-base-preparation.md) owns
cancellation, and the [runtime](./mokly-runtime.md#shutdown) owns shutdown
order.

## Environment

Each install starts from an allowed list of environment variables, not the
inherited environment, so a manager and its lifecycle scripts do not receive
an inherited secret such as `MOKLY_TOKEN`, `GITHUB_TOKEN`, or `NPM_TOKEN`.
The allowed list holds no secret:

- `PATH` and `HOME`.
- The proxy variables `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`, and `ALL_PROXY`,
  in upper and lower case.
- The certificate variables `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE`, and
  `SSL_CERT_DIR`.
- The variables that a process needs to start. Unix uses `TMPDIR`, `LANG`,
  `LC_ALL`, every `LC_*`, `TZ`, `USER`, and `LOGNAME`. Windows uses
  `SystemRoot`, `windir`, `ComSpec`, `PATHEXT`, `TEMP`, `TMP`, `USERPROFILE`,
  `APPDATA`, `LOCALAPPDATA`, `HOMEDRIVE`, `HOMEPATH`, `NUMBER_OF_PROCESSORS`,
  and `PROCESSOR_ARCHITECTURE`.
- The names that Mokly fixes, with the values that Mokly sets.

Mokly removes every other inherited variable. Windows matches a variable name
without case. Mokly passes no inherited `MOKLY_` variable to a package manager
or a lifecycle script.

pnpm, Yarn, and Bun installs set `GIT_ALLOW_PROTOCOL` to an empty value, so
they start no Git transport. A Bun install also sets these values:

- `BUN_INSTALL_GLOBAL_STORE=0`, so Bun uses no global store.
- `BUN_TMPDIR` to the `.tmp` folder of its private cache. Bun extracts each
  package there, so the byte bound counts the extraction and the cache removal
  deletes it.
- `BUN_INSTALL_GLOBAL_DIR` to a path below the root `package.json`, so the
  global folder never opens. Bun 1.2.0 to 1.4.3 resolve a locked `link:`
  dependency from the global folder, outside the private copy, so such an
  install fails and falls back. Bun 1.4.4 resolves a path link inside the
  project and installs it.
- `--no-env-file`, so Bun reads no project `.env` file.

Bun 1.2.0 to 1.4.3 ignore `--no-env-file`. They load `.env.production.local`,
`.env.local`, `.env.production`, and `.env` from the root that they select.
So while each Bun command runs, these files, in any letter case, are absent
from the install folder and from each folder above it in the private copy.
Lifecycle scripts of the install do not see them either. The files return
when Bun ends, also after a failure, the time limit, or a cancellation, so the
retained entry keeps the base files. Decision: keep the files out of Bun's
reach. Rejected: Bun 1.4.4 as the lowest supported version, because older Bun
installations would fall back.

The [token exposure rule](./mokly-upload.md#token-exposure) states the limit
of this protection for code that runs as the same user. Decision: the scripts
mode does not depend on a token. Rejected: scripts off when a token is present,
because every publish needs a token and would lose the opt-in.

## Manager Executables

Mokly finds each manager in the parent by the
[program lookup rule](./mokly-program-lookup.md). The child also receives only
absolute PATH entries, so a script interpreter cannot select historical code.
On Windows a native launcher runs directly. Standard npm-installed and
Corepack `.cmd` layouts use their Node CLI. When the PATH `bun` is the `.cmd`
launcher of the npm `bun` package, Mokly starts the `bun.exe` beside it. A source directory never supplies
the manager. Unsupported launchers fall back.

## Bounds And Stops

Version discovery and every selected install share one monotonic deadline. The
byte bound applies while an install runs. Mokly counts the private copy at
least once each second, and at once when the free space of its volume falls by
more than the rest of the bound. Only a count can stop the install for its
size, so another program that writes to the same volume does not stop it. Mokly
limits the extra counts that such a program can cause. A volume that does not
report its free space does not stop the install. Vanished files or directories
do not stop the install. Only a failed spawn or unavailable executable has the
typed command-unavailable result.

When Mokly stops a manager because of cancellation, the time limit, the byte
bound, or the bound on its output, it signals the manager's process group and
every process that descends from the manager through parent links when the
stop starts. This includes a process in a new session, such as a dependency
script that Yarn Classic starts in a new session on Linux and macOS. On Linux,
a stop while the manager runs also signals a descendant whose parent exited
before the stop. On macOS, a kill repeats its signal while a process lives, as
the [shutdown rule](./mokly-runtime.md#shutdown) says. Windows uses the
manager's owned job. Decision: signal every
descendant. Rejected: scripts off for Yarn Classic on Unix, because Classic
projects would lose the opt-in. Rejected: a documented limit in place of this
signal, because the runtime shutdown rule says that no orphan process survives.

Two limits remain. On macOS, a stop does not signal a descendant outside the
manager's process group whose parent exited before the stop. After a normal
finish, Mokly signals only the manager's process group, so a process in a new
session that a finished script left behind is outside that signal.

After the last signal of a stop, Mokly waits up to a short grace period for
the manager to exit and its output to close. Then the install ends with the
result that the stop gives, such as cancellation or the time-limit fallback.
This holds also when the manager has not exited or a process that the stop did
not end still holds the output open. Decision: bound the wait after a stop,
and keep the result that the stop gives. Rejected: return the manager's own
exit status while its output stays open, because this changes the dependency
tier of such a base. Rejected: a new error after the grace period,
because no requirement covers that failure.
