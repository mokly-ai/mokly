# Mokly Local Host

Status: Not built. Milestone 4 of the desktop local mode plan (`plans/desktop-local-mode.md#milestone-4-host-command-with-serve`) builds the command, its serve and its protocol. Milestone 8 (`plans/desktop-local-mode.md#milestone-8-agents-in-the-host-command`) builds the session lines and requests.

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
request starts a stopped serve at once.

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
writes its lines to its standard output. Standard error carries what plain
mode writes, in its plain form. Each line is one JSON object in UTF-8, ended
by LF. The command flushes its standard output after each line.

The first line is `hello`. Its `hostVersion` is the version of this protocol,
an integer that starts at 1. A change that a program of an earlier version
cannot read raises it. A program refuses a `hostVersion` that it does not
know, and stops the command. Each side ignores a line with an unknown `type`
and an unknown field of a known line, so that a later version can add both.
Decision: a version in the first line, because a program runs the CLI of each
checkout, so the two sides can come from different releases.

| Line                                                                | Meaning                                         |
| ------------------------------------------------------------------- | ----------------------------------------------- |
| `{"type":"hello","hostVersion":1,"version":V}`                      | The command runs. `V` is the SemVer of the CLI  |
| `{"type":"serve","state":"starting"}`                               | Serve is starting                               |
| `{"type":"serve","state":"ready","url":U}`                          | Serve answers at the loopback URL `U`           |
| `{"type":"serve","state":"stopped","retryInSeconds":N,"message":M}` | Serve stopped and starts again in `N` seconds   |
| `{"type":"branch","branch":B}`                                      | The branch of the checkout, as connect reads it |
| `{"type":"agent",...}`                                              | The state of `claude` and its models            |
| `{"type":"event","session":S,"number":N,"event":E}`                 | A new event of a session                        |
| `{"type":"answer","id":I,"result":R,"error":X}`                     | The answer to the request `I`                   |
| `{"type":"goodbye"}`                                                | The command ends                                |

`U` is the URL of serve's `listening` line. `M` is the plain error that serve
wrote to standard error before a failed exit, or null after a clean one.
`B` is the symbolic branch, or null when the checkout is detached, by the
[checkout rule](./mokly-connect.md#checkout) of connect. After `hello`, the
command writes its current `serve`, `branch` and `agent` lines, and then a new
line of a type when its value changes. The latest line of each type gives the
current value. [Local host agents](./mokly-local-host-agents.md#lines) gives
the `agent` and `event` lines.

Each request has a `type` and an `id`, a string that the program chooses. The
command answers each request once, with the same `id`. `error` is null, or it
holds a `code` and a `message`, and `result` is then null. A request that the
command cannot read gets the code `invalid-request`. A line with no readable
`id` gets no answer.

| Request                                                       | Result                               |
| ------------------------------------------------------------- | ------------------------------------ |
| `{"type":"start-serve","id":I}`                               | null. A stopped serve starts at once |
| The [session requests](./mokly-local-host-agents.md#requests) | As that section gives                |

## Lifeline And Ends

Standard input is the lifeline of the command. When a read from it returns
end-of-file or fails, the command ends as on `SIGTERM`. The command needs no
`MOKLY_LIFELINE` for this. Decision: standard input always ends the command,
because it carries the requests, so a program that ends can send no more.

On `SIGINT`, `SIGTERM`, `SIGHUP` or the end of its standard input, the command
writes `goodbye`, stops each running turn, stops serve, and exits with status 0. It
writes no line after `goodbye`. A second signal within one second is a copy of
the first. A later signal kills each agent process and ends serve at once.

## Failures

A failure before `hello` prints one error under the
[terminal error contract](./mokly-terminal-errors.md) and exits with status 1.
The codes are `cli-invalid`, `config-missing`, `config-invalid`, `git-failed`
and `server-failed`, with the meanings that
[connect's failures](./mokly-connect.md#failures) give them. A failure of
serve after `hello` is a `serve` line, not a failure of the command.
