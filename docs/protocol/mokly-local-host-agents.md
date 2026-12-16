# Mokly Local Host Agents

Status: Not built. Milestone 3 of the desktop local mode plan (`plans/desktop-local-mode.md#milestone-3-machine-login-turn-in-the-runner`) builds the machine login in the runner. Milestone 8 (`plans/desktop-local-mode.md#milestone-8-agents-in-the-host-command`) builds the rest of this page.

[`mokly host`](./mokly-local-host.md) runs agent sessions in its checkout for
the host program. This page gives the agent runner of the command, the
reader's own `claude` login, the record of the sessions, and the lines and the
requests of the sessions.

## Runner

The command runs the [agent runner](https://github.com/Firna-AI/agent-runner)
that the `mokly` binary holds, as
[connect's runner](./mokly-connect-agents.md#runner) does, with these
differences:

- The runner state lives in the `--state` folder, and it stays across runs of
  the command. Decision: state that stays, because one local run holds no
  grant of a host, so a later run reads no output that is not its reader's.
  The run-only state of connect was rejected for that reason.
- The runner starts with its machine-login setting, as [Login](#login) says.
- Each turn runs with the runner's `bypassPermissions` permission mode and no
  approval prompts, as every runner turn does.
- Git and `gh` use the reader's own saved logins. The command gives no Git
  credential route, and it puts no `gh` wrapper on the `PATH` of an agent
  process.
- A turn keeps the [environment](./mokly-local-host.md#environment) of the
  command, `CLAUDE_CONFIG_DIR` and `ANTHROPIC_API_KEY` included.

Decision: an agent acts with the reader's full rights, with no prompts.
A one-time notice, an approval before each risky step, and a mode picker with
full access and a supervised mode were rejected. Full access is the default of
comparable local agent apps, and every runner turn already runs this way.

The command finds `claude`, registers the
[Mokly MCP server](./mokly-connect-agents.md#mokly-mcp-server), and gives it a
[local serve origin](./mokly-connect-agents.md#local-serve-origin), as connect
does. It starts the runner again after a stop, with the delays of connect.

## Login

When the runner starts with its machine-login setting, it runs
`claude auth status --json`. When `loggedIn` is true, its `hello` offers the
login kind `machine` for `claude`. The command sends each turn with that kind,
with no token and no gateway URL. A login that ended fails at its first model
request, and the runner ends the turn with the error code `no-login`. A
`check-login` request runs the check again. While `claude` is missing, it
first finds `claude` again, and the runner checks its version.

## Record

The command keeps each session of the checkout and its events in the
`--state` folder, across runs. The events of a session have the numbers 1, 2,
3 and on, in order. A session takes its title from its first message: the
first line with text, with each run of white space as one space, trimmed, and
cut to 60 Unicode scalar values, with no ellipsis. Decision: a title from the
message itself, because a title from a model needs a key that the command does
not hold.

The command stops a turn after 2 hours, with the cause `time-limit`. When the
command ends during a turn, it stops the turn. A turn that has no end when the
command starts, as after a crash, ends as failed with the error code
`host-ended`.

## State Folder

When the command cannot create the `--state` folder or write in it, it starts
no runner and keeps no session record. The `agent` line and the requests of
this page then give `folder-unavailable`, as [Lines](#lines) and
[Requests](#requests) say.

## Lines

The `agent` line gives the state of `claude`:

- `state` is `starting` while the runner starts, `signed-in`, `signed-out`,
  `missing` when the runner offers no `claude`, or `folder-unavailable` when
  the command cannot use the [state folder](#state-folder).
- `login` holds what `claude auth status --json` gives of a signed-in login:
  its billing kind, `subscription` or `api-key`, its subscription name and its
  email. A field that the status does not give is null. `login` is null in
  each other state, `folder-unavailable` included.
- `models` lists the models and the efforts that the runner offers.

An `event` line gives one new event of a session, with its number. The events
are the reader's messages, the start of each turn, Claude's text, its tool
steps, its subagent threads with their steps, and the end of each turn. Each
event of a turn carries the turn's ID. A turn end holds its state, `finished`, `stopped` or `failed`, its cause, `member`,
`time-limit` or null, its duration, its changed files with their added and
removed line counts, and the `code` and `message` of a failed turn. The types
are Mokly's own, and they name no host.

## Requests

| Request                                                            | Result                                      |
| ------------------------------------------------------------------ | ------------------------------------------- |
| `{"type":"sessions","id":I}`                                       | Each session with its title and last number |
| `{"type":"events","id":I,"session":S,"after":N}`                   | The events of `S` after `N`, in order       |
| `{"type":"send","id":I,"session":S,"text":T,"model":M,"effort":F}` | The session that takes the message          |
| `{"type":"stop","id":I,"session":S}`                               | null                                        |
| `{"type":"check-login","id":I}`                                    | null, before the new `agent` line           |
| `{"type":"diff","id":I,"session":S,"turn":T,"file":N}`             | The [diff](#diffs) of one changed file      |

While the command cannot use the [state folder](#state-folder), each request
of this page gets `folder-unavailable`. A `send` with a null `session` starts a
new session. A `send` to a session whose turn runs steers that turn. A `send`
with blank text gets `invalid-request`. A `send` while `claude` is not signed
in gets `no-login`, and one while it is missing gets `agent-missing`. A request
that names a session that the record does not hold gets `session-not-found`. A
program that missed `event` lines, or a page that loads again, reads the events
after its last number with `events`.

## Diffs

A `diff` request reads the diff of one changed file of a turn. `N` is the
place of the file, from 0, in the changed files of the turn's end. The host
reads the diff from Git through the runner: the diff of the file now against
the branch's base. The result `kind` is one of these:

- `diff`, with the file's `path`, the `baseBranch` or null, the `patch` text,
  and `binary`, true for a binary file.
- `file-not-found`, `file-unavailable` or `file-too-large`, the runner's
  failures, with nothing more.

A turn that the session does not hold, a turn whose end the runner did not
give, and a place with no file get `file-not-found`. Decision: the host reads
the diff, rather than the program with its own Git read, so that the rules of
a turn's files live in one place. Changed files that do not open were
rejected.
