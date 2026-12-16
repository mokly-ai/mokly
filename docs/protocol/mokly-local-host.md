# Mokly Local Host

Status: Not built. Milestone 4 of the desktop local mode plan (`plans/desktop-local-mode.md#milestone-4-host-command-with-serve`) builds the command, its serve and its protocol. Milestone 8 (`plans/desktop-local-mode.md#milestone-8-agents-in-the-host-command`) builds the session lines and requests. An error line longer than 64 KiB ends `M` before that line, and gives a null `M` when it starts the error, until the long error lines item (`plans/follow-ups/serve-error-long-line-gives-null-message.md`) keeps its cut start.

`mokly host` hosts one checkout for a host program on the same computer. It
runs a serve for the checkout, the agent runner with the reader's own
`claude` login, and a record of the agent sessions. The program talks to the
command in JSON lines over its standard streams. The program can then show the
live screens of the checkout and run agent sessions in it, with no account and
no network service. [Local host agents](./mokly-local-host-agents.md) gives the
runner, the login, the record and the session requests.

Decision: one command hosts serve, the runner and the record of a checkout, so
that a host program in any language gets live screens and agent sessions. A
receiver of the runner in the host program was rejected, because the rules of
a turn would then exist twice. [`mokly connect`](./mokly-connect.md) links a
checkout to a host on another computer. This command serves a program on the
same computer, with no link and no credential of a host.

## Hosts

Mokly stays host-neutral. The command takes the host origin as an argument,
and no rule of this page names a host or gives one origin a special case, as
the [Hosts](./mokly-serve-host.md#hosts) rule of serve says.

## Usage

```bash
mokly host --config /work/app/mokly.config.json --host-origin app://example --state /data/host/3f2a
```

| Option          | Value                                                                      |
| --------------- | -------------------------------------------------------------------------- |
| `--config`      | The configuration, found by the normal discovery when the option is absent |
| `--host-origin` | The origin of the program's page, which serve admits                       |
| `--state`       | The absolute folder of the record and the runner state                     |

The command is hidden: `mokly --help` does not list it. `--host-origin` and
`--state` are required. A missing value, a host origin that breaks the
[host origin rules](./mokly-serve-host.md#the-option), or a `--state` that is
not absolute fails with `cli-invalid`. `--config` follows
[configuration discovery](./mokly-configuration.md#configuration-discovery).
The command creates the `--state` folder when it is missing.

When the command cannot create the `--state` folder, it writes the state
folder warning of [Standard Error](#standard-error) and runs on. Serve and the
lines and requests of this page keep working. Only the features that use the
folder stop, each with a typed cause, as
[Local host agents](./mokly-local-host-agents.md#state-folder) gives.
Decision: only these features stop, so that the live screens stay, as
[connect](./mokly-connect-agents.md#runner) stops only its agent features when
it cannot prepare its runner files. A failure before `hello` was rejected,
because it would also stop the screens.

## Checkout

The checkout is the Git work tree that holds the configuration. The command
fails with `git-failed` outside a Git work tree, and in a repository with no
commit. It serves the files of the checkout as they are, uncommitted changes
included, as [connect](./mokly-connect.md#checkout) does.

## Serve

The command starts one serve for the checkout by the rules of
[connect's serve](./mokly-connect.md#serve): the configuration, port 0, the
host origin as `--host-origin`, the JSON reporter and a lifeline. It starts
serve again after an exit, with the delays of connect. A `start-serve`
request starts a stopped or a failed serve at once.

## Environment

Serve and each agent process keep the environment of the command, so that
`claude`, `git` and `gh` act as they do in the reader's terminal. The path
variables follow the absolute-entries rule of
[connect's secrets](./mokly-connect.md#secrets): each child gets only the
absolute entries of `PATH` and of the loader and module path variables that
the rule names. Decision: the rule stays, so that a relative or empty entry
cannot run a program of the work tree. An unchanged environment was rejected
for that reason.

## Protocol

The program writes requests to the standard input of the command. The command
writes its lines to its standard output. Standard error carries the plain text
that [Standard Error](#standard-error) gives. Each line is one JSON object in
UTF-8, ended by LF. The command flushes its standard output after each line.

The first line is `hello`. Its `hostVersion` is the version of this protocol,
an integer that starts at 1. A change that a program of an earlier version
cannot read raises it. A program refuses a `hostVersion` that it does not
know, and stops the command. The program ignores a line with an unknown
`type`. Each side ignores an unknown field of a known line. So a later version
can add both. The command answers a request with an unknown `type`, as
[Requests](#requests) says. Decision: a version in the first line, because a
program runs the CLI of each checkout, so the two sides can come from
different releases.

| Line                                                               | Meaning                                                    |
| ------------------------------------------------------------------ | ---------------------------------------------------------- |
| `{"type":"hello","hostVersion":1,"version":V}`                     | The command runs. `V` is the SemVer of the CLI             |
| `{"type":"serve","state":"starting"}`                              | Serve is starting                                          |
| `{"type":"serve","state":"ready","url":U}`                         | Serve answers at the loopback URL `U`                      |
| `{"type":"serve","state":"stopped","retryInSeconds":N}`            | Serve exited with status 0 and starts again in `N` seconds |
| `{"type":"serve","state":"failed","retryInSeconds":N,"message":M}` | Serve failed and starts again in `N` seconds               |
| `{"type":"branch","branch":B}`                                     | The branch of the checkout, as connect reads it            |
| `{"type":"agent",...}`                                             | The state of `claude` and its models                       |
| `{"type":"event","session":S,"number":N,"event":E}`                | A new event of a session                                   |
| `{"type":"answer","id":I,"result":R,"error":X}`                    | The answer to the request `I`                              |
| `{"type":"goodbye"}`                                               | The command ends                                           |

`U` is the URL of serve's `listening` line. A `stopped` line has no `message`
field. A failure is a launch of serve that fails, or an exit of serve with a
status other than 0: a failed exit, a crash or a kill. `M` is as follows:

- After a failed launch, `M` is the error of the operating system that stopped
  the launch, the `<reason>` of the [`could not start`](#standard-error) warning.
- After an exit, `M` is the last error that serve wrote to standard error in
  the [plain error form](./mokly-terminal-errors.md#plain-compatibility)
  before the exit. This rule applies only when serve wrote the `failed` line
  of its [JSON reporter](./mokly-serve-host.md#json-reporter), or none of the
  four lines of that reporter. After another line, a crash or a kill gives a
  null `M`.
- Otherwise, `M` is null.

The command redacts each `M` as [Secrets](./mokly-connect.md#secrets) says.
It escapes each control character of `M` as `\u` and four hexadecimal digits,
except the LF between two lines of an error. `M` holds at most 64 KiB, cut
between UTF-8 characters, also when one line of the error is longer.
Decision: a failure has its own state, so that a program can tell it from a
clean exit. One `stopped` state for each exit was rejected, because a failure
with no error text then looked like a clean exit.

`B` is the symbolic branch, or null when the checkout is detached, by the
[checkout rule](./mokly-connect.md#checkout) of connect. After `hello`, the
command writes its current `serve`, `branch` and `agent` lines, and then a new
line of a type when its value changes. The latest line of each type gives the
current value. [Local host agents](./mokly-local-host-agents.md#lines) gives
the `agent` and `event` lines.

## Requests

Each request has a `type` and an `id`, a string that the program chooses. The
command answers each request once, with the same `id`. `error` is null, or it
holds a `code` and a `message`, and `result` is then null. A request with a
readable `id` and a string `type` that the command does not know gets the code
`unknown-request`. A request with a readable `id` that the command cannot read
otherwise, such as one with no `type` or with a `type` that is not a string,
gets `invalid-request`. A line with no readable `id` gets no answer. Decision:
the command answers an unknown request rather than ignoring it, because a
program would otherwise wait for an answer that never comes. The answer also
tells a newer program to hide a feature that the command does not have.

A request line holds at most 1 MiB (1,048,576 bytes) before its LF. The
command skips a longer line, gives it no answer, writes the request line
warning of [Standard Error](#standard-error), and reads on. Bytes after the
last LF at the end of the input are no request. Decision: a limit, so that one
line cannot grow the memory of the command with no bound. The
[Mokly MCP server](./mokly-mcp.md#protocol) has the same limit.

| Request                                                       | Result                                           |
| ------------------------------------------------------------- | ------------------------------------------------ |
| `{"type":"start-serve","id":I}`                               | null. A stopped or a failed serve starts at once |
| The [session requests](./mokly-local-host-agents.md#requests) | As that section gives                            |

## Unread Output

While the program does not read the standard output of the command, the lines
of the command wait. The waiting lines follow the rule of their type:

- A new `serve`, `branch` or `agent` line replaces the waiting line of its
  type, and goes after the other waiting lines. A program can so miss values
  between two lines of a type. A line can repeat the value of the line before
  it.
- Answers stay in order, and the command keeps each answer. When the waiting
  answers pass 16 MiB, the command ends as at the end of its standard input.
- `hello` and `goodbye` stay, as the first line and the last line.
- The command can drop a waiting `event` line. A program reads the missed
  events as [Local host agents](./mokly-local-host-agents.md#requests) gives.

While the program does not read the standard error of the command, the command
keeps at most 1 MiB of waiting text there, and drops the text above that
limit. When the command can write again, it writes the dropped lines warning
of [Standard Error](#standard-error) with the count of the dropped lines.

Each new type of line chooses one of these rules. Decision: each type of line
has its own rule, so that the memory of the command stays bounded while the
program does not read, and a program that reads again still gets each answer
and the current state. One byte limit for all output was rejected, because it
would end the command for a program that only pauses or never reads standard
error. A slower read of requests was rejected, because standard input is also
the lifeline.

## Standard Error

The command writes standard error in plain mode. Each warning is
`! {message}`, the plain warning form of the
[terminal output contract](./mokly-terminal-output.md#colour-glyphs-and-width):

```text
! Serve could not start: <reason>. Retrying in <seconds> s.
! A child process could not be ended: <reason>.
! Serve output could not be read: <reason>.
! A serve output line was too long to show.
! A serve report line was too long to read.
! The host command could not create its state folder: <reason>.
! A request line was too long to read.
! The host command dropped <count> stderr lines, because standard error was not read.
```

The first five warnings come in the cases of
[connect's warnings](./mokly-connect-output.md#warnings), with the same
meanings. The `<seconds>` of `could not start` is the `retryInSeconds` of the
`failed` line. `could not create its state folder` comes when the command
cannot create the `--state` folder, and its `<reason>` is the error of the
operating system. `A request line was too long` comes once for each request
line that [Requests](#requests) skips. `dropped` comes as
[Unread Output](#unread-output) says. With a count of 1, its text is
`dropped 1 stderr line,`. The command redacts the input of each warning as
[Secrets](./mokly-connect.md#secrets) says, and escapes the control characters
of that input.

The command writes each standard error line of serve to its own standard
error, and each warning of Mokly's own libraries as a warning line, each
redacted as [Secrets](./mokly-connect.md#secrets) says. A serve line above
64 KiB becomes the `too long to show` warning. Before `hello`, standard error
also carries the error of a failure, as [Failures](#failures) says.

## Lifeline And Ends

Standard input is the lifeline of the command. When a read from it returns
end-of-file or fails, the command ends as on `SIGTERM`. The command needs no
`MOKLY_LIFELINE` for this. Decision: standard input always ends the command,
because it carries the requests, so a program that ends can send no more.

On `SIGINT`, `SIGTERM`, `SIGHUP` or the end of its standard input, the command
writes `goodbye`, stops each running turn, stops serve, and exits with status 0. It
writes no line after `goodbye`. The end of standard input, and the end at the
answer limit of [Unread Output](#unread-output), count as the first signal
when no signal came before. A signal within one second after the first signal
is a copy of it. A later signal kills each agent process and ends serve at
once.

## Failures

A failure before `hello` prints one error under the
[terminal error contract](./mokly-terminal-errors.md) and exits with status 1.
The codes are `cli-invalid`, `config-missing`, `config-invalid`, `git-failed`
and `server-failed`, with the meanings that
[connect's failures](./mokly-connect.md#failures) give them. A failure of
serve after `hello` is a `serve` line, not a failure of the command.
