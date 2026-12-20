# Mokly Connect Output

This page gives the stdout lines of [`mokly connect`](./mokly-connect.md), its
stderr warnings but one in [Ends](./mokly-connect.md#ends), and their decision.

## Lines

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

## Warnings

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
! Connect could not prepare the gh helper: <reason>.
! Connect could not prepare the agent runner files: <reason>.
! Connect could not prepare the agent runner filter: <reason>.
! Connect could not prepare .context/attachments/.gitignore: <reason>.
```

`could not start` comes each time serve cannot start, and `agent runner
stopped` each time the runner stops before the command ends. Their
`<seconds>` is the delay before the next start, for serve the `retryInSeconds`
of the `stopped` [status line](./mokly-connect-link.md#status-channel).
`could not be ended` comes when the command cannot end serve or a process that
checks the CLI of the checkout. `could not be read` comes when it cannot read
the stderr of serve, and `too long to read` when it drops a serve report line
over its limit. The `local serve origin`, `MCP server`, `gh helper`, `runner
files` and `runner filter` warnings come when the command cannot open its
origin, register the server, prepare the `gh` wrapper, or prepare the files or
the output filter of the runner, as
[Mokly Connect Agents](./mokly-connect-agents.md) says. The
`.context/attachments/.gitignore` warning comes once when `.context` or
`.context/attachments` is not a folder, or when the command cannot write that
file, as [Attachments](./mokly-connect-agents.md#attachments) says. The `local serve
request` warning comes each time the origin cannot accept a request, once each
second while the cause lasts. `<reason>` is the error of the runner in `agent
runner stopped`, or `it exited` when the runner ends with no error, and in
`runner filter`. In `MCP server` and `gh helper`, it is a short fixed cause or
the error of the operating system. Else it is the error of the operating
system. The command redacts the input of each warning as
[Secrets](./mokly-connect.md#secrets) says, and escapes the control characters
of that input. Decision: each recovered failure prints its cause, because the
host sees only a `stopped` line.

The command writes each stderr line of serve to its own stderr, and each
warning of the agent runner and of Mokly's own libraries as a warning line,
each redacted as [Secrets](./mokly-connect.md#secrets) says. A serve line
above 64 KiB becomes the `too long to show` warning.
