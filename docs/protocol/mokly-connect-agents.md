# Mokly Connect Agents

[`mokly connect`](./mokly-connect.md) links a checkout to a host, so that the
host can run agent sessions in the checkout. This page gives the requirements
and the decisions for the agent runner of the command.
[Output](./mokly-connect-output.md) gives the `agent` line and the warning of
each failure on this page.

## Runner

The `mokly` binary holds the
[agent runner](https://github.com/Firna-AI/agent-runner). The command runs it
over the [runner channel](./mokly-connect-link.md#runner-channel) of the link.
The only root of the runner is the work tree root. Its state lives in a
private folder of the run, which the command deletes when it exits. The state
stays across restarts of the runner inside the run. Decision: run-only state,
because one run holds exactly one grant, and a later run, perhaps for another
host, must not read the agent output of an earlier run. State in the
[state folder](./mokly-connect.md#checkout) under `checkoutId` was rejected
for that reason.

When the command [ends](./mokly-connect.md#ends), it deletes the private folder
only after each agent process of the run has exited. This includes an agent
process of an earlier start of the runner. Decision: the command waits for
these exits with no time limit. A time limit was rejected, because the command
could then delete the folder while an agent process still runs and uses it.

The command keeps each child process of the runner waitable, as the
[host rule](https://github.com/Firna-AI/agent-runner/blob/c853e2ff31a5f3b3f6eef832f907520a4fa49809/docs/turns-and-agents.md#agent-programs-and-processes)
of the runner says.

Self-update, ports and skills stay off. Decision: these features stay off,
because the command already knows the port of serve, and a source edit needs
none of them. The host decides on secret runs and backend tools, because the
runner always offers its `run_with_secrets` tool.

When the runner stops before the command ends, the command starts it again
after a delay. The first delay is 1 second. Each stop doubles it, up to 30
seconds. The delay goes back to 1 second after a run of 60 seconds.

After the `agent runner stopped` warning and before the delay, the command
kills each agent process of the stopped runner that still runs. The delay
starts only after each of these processes has exited. Decision: the command
kills them before it retries, because a running one keeps the state of the
runner locked, so each retry fails with a wrong cause. A wait for each process to end
through its own grace period was rejected, because the runner offers no call
that only waits.

When the command cannot prepare the files or the output filter of the runner,
it starts no runner. The link and serve keep working.

## Attachments

The context folder of the runner is on. The runner adds `/.context/` to the
local Git exclude file of the checkout and makes `.context/attachments/` in
the work tree. It writes there each file that the host attaches to a message,
and the agent gets the path of each file. The command sets no other
attachments folder. The files stay in the checkout when the command ends.
Decision: the attachments go into `.context/attachments/` of the checkout,
because the agent and the member then find each file beside the code. The
folder `attachments` of the private folder of the run, outside the checkout,
was rejected for that reason.

When `.context/attachments/.gitignore` does not exist, the command writes it
with the one line `*`. It keeps an existing file. Decision: the command adds
this file to the exclude rule, because a committed `!.context/` rule of the
repository then still keeps each attachment out of `git status`, so no commit
and no pull request takes an attachment.

When `.context` is a file or a link, the runner leaves it alone. The command
then prints one warning and goes on. Decision: warn and go on, because the
link, serve and the messages without attachments still work. A stop of the
command was rejected for that reason.

[Agent sessions: attachments](./cloud/agent-sessions-attachments.md#delivery-to-the-agent)
gives what Mokly Cloud sends.

## Agent Programs

The command finds `claude` by the
[program lookup rule](./mokly-program-lookup.md) and gives its path to the
runner. The runner offers an agent program only at the version that the
runner checks. The command offers no other agent program. It prints one line
for each agent program, as [Output](./mokly-connect-output.md#lines) says.

## Mokly MCP Server

The command registers the Mokly MCP server with its runner, so every agent
process gets it. The server is a command of the same `mokly` binary. When the
registration fails, the runner starts without the server. Decision: the
command registers the server, because it reads the entries, the pictures and
the build errors from serve, and only the command knows the port. A host then
names no MCP server in its turns.

[Mokly MCP Server](./mokly-mcp.md) gives the rules of the server itself.

## Local Serve Origin

The server gets `MOKLY_SERVE_ORIGIN`, such as `http://127.0.0.1:43127`. It
names one loopback origin of the command, not the origin of serve. The command
opens this origin when it starts, before serve is ready, and keeps it for the
whole run. When the command cannot open the origin, the server gets no
`MOKLY_SERVE_ORIGIN`. Decision: one origin for the whole run, because a turn
that starts before serve is ready, or that runs across a restart of serve,
would otherwise hold no origin or a dead one. The origin of serve in each turn
was rejected for that reason.

The command forwards each request on this origin to the current serve by the
rules of [screen requests](./mokly-connect-link.md#screen-requests), with two
differences. It keeps the `Host` of the request. It removes the hop-by-hop
headers of HTTP/1.1 in both directions. Decision: the `Host` stays, because
serve refuses each request whose `Host` is not a loopback name, to guard
against DNS rebinding. A rewritten `Host` would pass that guard.

## Runner Helpers

The runner starts helper processes of `mokly` for each agent process. These
helpers are hidden arguments under `connect`. `mokly` has no top-level
command for them. One helper gives Git the GitHub token of a turn
whose credential names a Git credential route.

When the command finds `gh` by the
[program lookup rule](./mokly-program-lookup.md) at its start, each agent
process finds a `gh` wrapper of the command first on its `PATH`. In a turn
whose credential names a Git credential route, each `gh` call acts with the
GitHub token of that turn, which the wrapper gets for that one call. Outside
such a turn, `gh` gets a value that is not a credential in place of each
GitHub token. So no saved login is the credential of a call, each call that
needs GitHub fails, and `gh` saves no login. In a turn, `gh` gets that value
in place of the token of each GitHub Enterprise Server host. `gh` never gets
the `GH_TOKEN`, `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN` or
`GITHUB_ENTERPRISE_TOKEN` of the agent process. `gh` gets the arguments of the
call unchanged. Its exit status, its standard streams and its signals reach
the caller. The command writes the token to no file and prints it nowhere.
When the real `gh` cannot start, the call prints one error line and fails.
Decision: a wrapper that asks for the token at each call, rather than a fixed
`GH_TOKEN` at the start of a turn, because the host makes the token of a turn
at its first Git request and can replace it during the turn. Decision: a value
that is not a credential, rather than no token, because `gh` with no token
reads a saved login, and rather than a refusal of the call, because a refusal
also blocks the calls that need no GitHub, such as help.

When the command cannot prepare the wrapper, the runner starts without it.
