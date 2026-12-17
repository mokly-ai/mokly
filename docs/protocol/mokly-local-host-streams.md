# Local Host Streams

Status: The `agent` and `event` lines, and the stop of the running turns and the agent processes at the end, are not built yet. Milestone 8 of the desktop local mode plan (`plans/desktop-local-mode.md#milestone-8-agents-in-the-host-command`) builds them.

This page gives the standard streams of [`mokly host`](./mokly-local-host.md):
the lines that wait while the host program does not read, the text of
standard error, and the ends of the command.
[Protocol](./mokly-local-host.md#protocol) gives the lines, and
[Requests](./mokly-local-host.md#requests) gives the requests.

The command reads and writes its standard streams in blocking mode, also when
the program gives it nonblocking pipes, as
[Mokly standard streams](./mokly-standard-streams.md) says.

## Unread Output

While the program does not read the standard output of the command, the lines
of the command wait. The waiting lines follow the rule of their type:

- A new `serve`, `branch` or `agent` line replaces the waiting line of its
  type, and goes after the other waiting lines. A program can so miss values
  between two lines of a type. A line can repeat the value of the line before
  it.
- Answers stay in order, and the command keeps each answer while it runs.
  When the waiting answers pass 16 MiB, the command writes the answer limit
  warning of [Standard Error](#standard-error), and ends as at the end of its
  standard input.
- `hello` stays as the first line. `goodbye` goes after each other waiting
  line, as the last line.
- The command can drop a waiting `event` line. A program reads the missed
  events as [Local host agents](./mokly-local-host-agents.md#requests) gives.

At the end of the command, the lines that still wait after the wait of
[Lifeline And Ends](#lifeline-and-ends) are lost.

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
! The host command stops, because standard output was not read and the waiting answers passed 16 MiB.
```

The first five warnings come in the cases of
[connect's warnings](./mokly-connect-output.md#warnings), with the same
meanings. The `<seconds>` of `could not start` is the `retryInSeconds` of the
`failed` line. `could not create its state folder` comes when the command
cannot create the `--state` folder, and its `<reason>` is the error of the
operating system. `A request line was too long` comes once for each request
line that [Requests](./mokly-local-host.md#requests) skips. `dropped` comes as
[Unread Output](#unread-output) says. With a count of 1, its text is
`dropped 1 stderr line,`. `The host command stops` comes once, when the
waiting answers pass 16 MiB and the command ends for that reason. The command
redacts the input of each warning as
[Secrets](./mokly-connect.md#secrets) says, and escapes the control characters
of that input.

The command writes each standard error line of serve to its own standard
error, and each warning of Mokly's own libraries as a warning line, each
redacted as [Secrets](./mokly-connect.md#secrets) says. A serve line above
64 KiB becomes the `too long to show` warning. Before `hello`, standard error
also carries the error of a failure, as
[Failures](./mokly-local-host.md#failures) says. Before each other line,
standard error can carry the blocking mode warning of
[Mokly standard streams](./mokly-standard-streams.md#warning).

## Lifeline And Ends

Standard input is the lifeline of the command. When a read from it returns
end-of-file or fails, the command ends as on `SIGTERM`. The command needs no
`MOKLY_LIFELINE` for this. Decision: standard input always ends the command,
because it carries the requests, so a program that ends can send no more.

On `SIGINT`, `SIGTERM`, `SIGHUP` or the end of its standard input, the command
writes `goodbye`, stops each running turn, and stops serve. It then waits up to
one second for each output stream to take its waiting lines, and exits with
status 0. It writes no line after `goodbye`. The end of standard input, and
the end at the answer limit of [Unread Output](#unread-output), count as the
first signal when no signal came before. A signal within one second after the
first signal is a copy of it. A later signal kills each agent process and ends
serve at once, and the command then does not wait for its output streams.

The lines that still wait after that wait are lost, and the last line can stop
before its LF. So output that ends without `goodbye` lost lines. A program
drops a last line that has no LF.

Decision 8 A of the desktop local mode plan
(`plans/desktop-local-mode.md#8-host-output-at-its-end-a`), by Cal on
2026-12-17: the end of the command is bounded, and the command can end with
lines that it did not write, so that a program that does not read cannot hold
the command. A missing `goodbye` tells the program that it lost lines.
Rejected: a separate exit status for lost lines, a wait while the program
reads, and a `stop` request.
