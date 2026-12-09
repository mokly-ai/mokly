# Mokly Connect

Status: No program that starts `connect` applies the start rules of [Secrets](#secrets) yet. [Milestone 9 of the agents panel plan](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md#milestone-9-session-sandbox) applies them in the branch sandbox template. The [member link item](../../plans/follow-ups/connect-member-link.md) applies them to the command of members.

`mokly connect` links a checkout to a host over the
[connect link](./mokly-connect-link.md). It starts a `mokly serve` for the
checkout, runs the agent runner inside the `mokly` binary, and keeps one
outbound link open until it stops. The host can then show the live screens of
the checkout and run agent sessions in it. The command names no host.

Decision: `connect` is an MIT CLI command that takes an endpoint and a code.
A command of one hosted service was rejected: Mokly never depends on one.

## Usage

```bash
MOKLY_ENDPOINT=https://host.example/v1/connect/exchange MOKLY_CONNECT_CODE=CODE mokly connect
mokly connect --endpoint https://host.example/v1/connect/exchange --code CODE --name build-box
```

| Option       | Environment          | Value                                                    |
| ------------ | -------------------- | -------------------------------------------------------- |
| `--endpoint` | `MOKLY_ENDPOINT`     | The exchange URL of the host                             |
| `--code`     | `MOKLY_CONNECT_CODE` | The one-use connect code that the host issued            |
| `--config`   | None                 | The configuration, found by the normal discovery         |
| `--name`     | None                 | The machine label, or else the host name of the computer |

An option overrides its environment variable. The endpoint and the code are
required. A missing or empty value fails with `cli-invalid` before the command
starts serve. Value options follow the [value rules of publish](./mokly-upload.md#cli). `--config` follows
[configuration discovery](./mokly-configuration.md#configuration-discovery).
The machine label loses its control characters and is cut to 100 UTF-8 bytes.

On `connect`, the global option `--debug-timings` only selects
[plain output](./mokly-terminal-output.md#output-mode). The command writes no
[timing records](./mokly-timings.md#opt-in-timings). Decision: the option stays
accepted, because a `cli-invalid` refusal adds a failure to a harmless option.

The endpoint is an absolute `https:` URL with no userinfo and no fragment. An
`http:` endpoint is allowed only for a loopback host: `localhost`, an address in
`127.0.0.0/8`, or `::1`. Decision: the endpoint is the exchange URL itself, like
the Plan URL of publish, so that each host chooses its own paths.

## Secrets

The command redacts the code and the link token as the
[token exposure rule](./mokly-upload.md#token-exposure) of publish says. It keeps the
link token in memory only and never prints it. Decision: memory only, because
the agent runs as the same user and can read every file of that user. Set the
code in `MOKLY_CONNECT_CODE`, not with `--code`, because every user can read a
command line. Serve and the agent processes do not get `MOKLY_CONNECT_CODE` or
`MOKLY_ENDPOINT`. Each child process gets only the absolute entries of `PATH`,
`LD_LIBRARY_PATH`, `LD_PRELOAD`, `LD_AUDIT`, `GCONV_PATH`, `PYTHONPATH`,
`PYTHONHOME`, `NODE_PATH`, `DYLD_LIBRARY_PATH`, `DYLD_FRAMEWORK_PATH`,
`DYLD_FALLBACK_LIBRARY_PATH`, `DYLD_FALLBACK_FRAMEWORK_PATH`,
`DYLD_VERSIONED_LIBRARY_PATH`, `DYLD_VERSIONED_FRAMEWORK_PATH` and
`DYLD_INSERT_LIBRARIES`, in their order, joined with `:`. Entries split at `:`,
in `LD_LIBRARY_PATH` also at `;`, and in `LD_PRELOAD` also at spaces. A variable
with no absolute entry is not set. A child gets `PYTHONUSERBASE` only when it is
absolute, and `BASH_ENV` only when it is absolute and holds no `$` and no
backquote, because Bash expands the value before it reads the file. This rule
changes no other variable, such as `NODE_OPTIONS`, `RUBYLIB` and `PERL5LIB`.
Decision: absolute entries only, because a relative or empty entry resolves in
the work tree. The rule does not guard turn credentials: serve and the agents
run checkout code by design. A refusal to start was rejected: it adds a failure.

The program that starts `connect` starts it from a folder outside the work tree,
with an absolute `--config`. It passes only absolute entries in `PATH` and in
each path variable whose name starts with `LD_` or `DYLD_`, none inside the work
tree. When it also clones the checkout, as a branch sandbox does, it starts
`connect` right after the clone, before the install or any other branch code
runs. Decision: these start rules, because the loader, `env` and `npx` use these
variables and the start folder before `connect` runs, so a work-tree library,
`node` or CLI could take the code and the link token, and the install can change
files outside the work tree. A filter or a check in `connect` or the npm
launcher, in place of these rules, was rejected: the loader runs before both.

## Checkout

The checkout is the Git work tree that holds the configuration. The command
fails with `git-failed` outside a Git work tree, and in a repository with no
commit. The exchange describes the checkout with these values:

- `repository` comes from the remotes by the rules of
  [repository identity](./mokly-upload.md#repository-and-revision-identity),
  with no `--repository` override.
- `configPath` is the path from the work tree root to the configuration.
- `branch` is the symbolic branch of Git, or `null` when the checkout is
  detached. The command also sends `null` when the name of the branch breaks
  the grammar of [`branch`](./mokly-connect-link.md#exchange). It then prints
  the `branch` line, as [Output](#output) says. The command reads no CI variables.
- `headSha` is the commit of `HEAD`.
- `checkoutId` is the first 16 hexadecimal characters of the SHA-256 of the
  machine ID, the real path of the work tree root, and `configPath`, each
  followed by LF.

The machine ID is a random 128-bit value in hexadecimal. The command creates it
once in the state folder: `$XDG_STATE_HOME/mokly` on Linux when it is absolute,
or else `~/.local/state/mokly`, and `~/Library/Application Support/Mokly` on
macOS. It is not a secret. Decision: the identity includes the machine ID,
because two machines can hold one repository at the same path.

When the command cannot read or write the machine ID, it prints the `machine ID`
warning of [Output](#output) and uses a random ID for this run only. Decision: a
run-only ID, not a failure, so that a read-only home does not stop the link.

The command serves the files of the checkout as they are, uncommitted changes
included. Decision: no clean checkout is required, unlike publish, because an
agent session works on the files as they are. When the branch changes, the
command sends a `branch` [status line](./mokly-connect-link.md#status-channel).

## Serve

The command starts one serve for the checkout. It looks for the first
`node_modules/.bin/mokly` from the folder of the configuration upward. When
that CLI accepts a host origin, the command runs its serve, or else serve from
its own binary. Decision: the CLI of the checkout serves when it can, to keep
its pinned version. The fallback lets a checkout with no install show screens.

The command passes the configuration, port 0, and the `hostOrigin` of the exchange as `--host-origin` to serve.
Serve must [admit that origin](./mokly-serve-host.md): it answers the requests of that origin and lets that origin frame its pages.
The command selects the [JSON reporter](./mokly-serve-host.md#json-reporter) of serve. It takes the loopback address of serve
from the `listening` line. After the `ready` line, it reports serve as ready and sends screen requests to that address only.
The command gives serve a [lifeline](./mokly-serve-host.md#lifeline) and keeps the write end of its pipe until it exits.
So serve and its sidecars end with the command. Decision: no lifeline probe, because each CLI that accepts `--host-origin` holds it.

When serve exits, the command sends a `stopped` status line and starts serve
again after a delay. The first delay is 1 second. Each exit doubles it, up to
30 seconds. The delay goes back to 1 second after serve stays ready for 60
seconds. When the state of serve changes, the command sends the current state
in a `serve` [status line](./mokly-connect-link.md#status-channel).

## Agents

[Mokly Connect Agents](./mokly-connect-agents.md) specifies the agent runner,
its agent programs and helpers, the Mokly MCP server and its loopback origin.

## Output

The command writes plain lines to stdout in every output mode:

```text
Mokly connect serve: checkout <version>
Mokly connect serve: bundled <version>
Mokly connect agent claude <version>: offered
Mokly connect agent claude: not offered, needs <version>
Mokly connect branch name not sent: it breaks the branch grammar
Mokly connect linked: <viewer-url>
Mokly connect reconnecting in <seconds> s
Mokly connect ended by the host: <reason>
```

The `serve` line names the CLI that serves, each time serve starts. The
`agent` line comes once, when the runner sends its first `hello`. Its second
form gives the version that works, also when `claude` is missing. The `branch`
line comes when the name of the branch breaks the grammar, at the exchange and
after each change of the branch. The `linked` line comes after each opened
socket. `<reason>` is the close reason of the host, with control characters
escaped, or `token not accepted` after a 401 upgrade answer.

The command writes these warnings to stderr, in the warning form of the
[terminal output contract](./mokly-terminal-output.md#colour-glyphs-and-width).
In plain mode, each warning is `! {message}`:

```text
! Serve could not start: <reason>. Retrying in <seconds> s.
! A child process could not be ended: <reason>.
! Serve output could not be read: <reason>.
! A serve output line was too long to show.
! A serve report line was too long to read.
! Connect could not use the machine ID file. This run uses a temporary ID.
! The agent runner stopped: <reason>. Retrying in <seconds> s.
! Connect could not start the local serve origin: <reason>.
! Connect could not accept a local serve request: <reason>.
! Connect could not register the Mokly MCP server: <reason>.
! Connect could not prepare the agent runner files: <reason>.
! Connect could not prepare the agent runner filter: <reason>.
```

`could not start` comes each time serve cannot start, and `agent runner
stopped` each time the runner stops before the command ends. Their
`<seconds>` is the delay before the next start, for serve the `retryInSeconds`
of the `stopped` [status line](./mokly-connect-link.md#status-channel).
`could not be ended` comes when the command cannot end serve or a process that
checks the CLI of the checkout. `could not be read` comes when it cannot read
the stderr of serve, and `too long to read` when it drops a serve report line
over its limit. The `local serve origin`, `MCP server`, `runner files` and
`runner filter` warnings come when the command cannot open its origin, register
the server, or prepare the files or the output filter of the runner, as
[Mokly Connect Agents](./mokly-connect-agents.md) says. The `local serve
request` warning comes each time the origin cannot accept a request, once each
second while the cause lasts. `<reason>` is the error of the runner in `agent
runner stopped`, or `it exited` when the runner ends with no error, and in
`runner filter`. It is a short fixed cause in `MCP server`, and else the error
of the operating system. The command redacts the input of each warning as
[Secrets](#secrets) says, and escapes the control characters of that input.
Decision: each recovered failure prints its cause, because the host sees only a
`stopped` line.

The command writes each stderr line of serve to its own stderr, and each
warning of the agent runner and of Mokly's own libraries as a warning line,
each redacted as [Secrets](#secrets) says. A serve line above 64 KiB becomes
the `too long to show` warning.

## Ends

On `SIGINT`, `SIGTERM`, or `SIGHUP`, the command sends the goodbye status line,
stops each running agent process, stops serve, closes the socket with code
1000, and exits with status 0. After the goodbye, it sends no status line for a
change of serve or of the branch. A signal within one second of the first is a
copy of it. A later signal kills each agent process and ends serve at once,
with status 0. Decision: `SIGHUP` counts, as in serve, and copies count once,
as in build, because a closed terminal and the npm launcher send copies.

The host ends the link with close code 4403 or 4409, or with a 401 answer to an
upgrade. The command then prints the `ended by the host` line, stops each
running agent process, stops serve, and exits with status 0. Decision: status 0,
because the host asked for the end, so a supervisor must not restart it.

Before the command exits, it waits for each agent process to exit. Then it
deletes the private folder of the run. A failure prints `! Connect could not delete the agent runner files: <reason>.`

A lost socket does not end the command. Serve and the agent processes keep
running, and the command reconnects with the delay of
[the socket](./mokly-connect-link.md#the-socket). A paused machine resumes
with the same process and reconnects with the same link token.

## Platforms

The command runs on Linux and macOS. On Windows it fails at once with
`connect-unsupported-platform`, because the runner does not support Windows.

## Failures

Each failure prints one error under the
[terminal error contract](./mokly-terminal-errors.md) and exits with status 1,
as [exit statuses](./mokly-terminal-errors.md#exit-statuses) says.

| Code                           | When                                                                                         |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| `cli-invalid`                  | An option or a required value is missing or invalid                                          |
| `config-missing`               | No configuration is found                                                                    |
| `config-invalid`               | The configuration is invalid                                                                 |
| `git-failed`                   | The checkout, its commit or its repository cannot be read                                    |
| `server-failed`                | The command cannot start its runtime, HTTP client or signal handlers, or find its own binary |
| `connect-unsupported-platform` | The command runs on Windows                                                                  |
| `connect-refused`              | The host refuses the exchange, or its 200 answer is invalid or does not arrive in time       |
| `connect-unsupported-version`  | The host answers the exchange with 426                                                       |

Decision: `server-failed`, as for a server that cannot start. A new connect code
was rejected: these failures are rare, and the detail names the failed part.

The `connect-unsupported-version` hint names `npm install @mokly/mokly@latest`.
The command retries the exchange and the upgrade after the answers that
[the link](./mokly-connect-link.md#exchange) marks for a retry, until it gets a
refusal or a signal. A crash of serve is not a failure of the command.
