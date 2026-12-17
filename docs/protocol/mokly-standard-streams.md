# Mokly Standard Streams

This page gives the mode of the standard streams of every `mokly` command:
standard input, standard output and standard error. The
[local host](./mokly-local-host-streams.md), the
[MCP server](./mokly-mcp.md#protocol) and the
[Serve lifeline](./mokly-serve-lifeline.md) read and write these streams by
this rule.

## Blocking Mode

On Linux and macOS, every `mokly` command sets descriptors 0, 1 and 2 to
blocking mode at its start. These descriptors are standard input, standard
output and standard error. The command clears the `O_NONBLOCK` status flag of
each one before it reads or writes any standard stream. A descriptor that is
closed when the command starts gets no warning.

A read in blocking mode waits for data or for the end of the stream. A write
in blocking mode waits until the stream takes the data. So an empty input pipe
is not the end of the input, and a full output pipe does not drop a line, also
when a program gives `mokly` nonblocking pipes. Such a program can be one that
uses Python `asyncio`. A terminal that a crashed program left in nonblocking
mode gets the same change.

On Windows, the command does not change its standard streams.

## Warning

When the command cannot set an open descriptor to blocking mode, it writes one
warning line on standard error for that descriptor, and runs on:

```text
! Mokly could not make standard input blocking: <reason>.
! Mokly could not make standard output blocking: <reason>.
! Mokly could not make standard error blocking: <reason>.
```

`<reason>` is the error of the operating system. The command tries all three
descriptors first. It writes the warning lines after it reads its command
line, before each other line of standard error. Help and version write no
warning, because they
[write no standard error](./mokly-terminal-help.md). The line has the plain
warning form of the
[terminal output contract](./mokly-terminal-output.md#colour-glyphs-and-width)
in every output mode and for every command, because it comes from the start
step that all commands share, not from the output of one command.

## Shared Mode

The mode belongs to the open file description, which is one open instance of a
pipe end, a socket or a terminal. A descriptor that a process inherits or
duplicates shares the open file description of its source, as
[POSIX `fcntl`](https://pubs.opengroup.org/onlinepubs/9799919799/functions/fcntl.html)
says. So each other process that holds such a shared descriptor also sees
blocking mode after the command starts. An example is the shell that gave the
command its terminal. A separate open of the same terminal or pipe keeps its
own mode. The end of a pipe or socket pair that the launcher keeps for itself
also keeps its own mode.

This cost is accepted. Node makes the same change for each child process that
it starts.

Decision 9 E of the desktop local mode plan
(`plans/desktop-local-mode.md#9-nonblocking-standard-streams-of-mokly-e`), by
Cal on 2026-12-17: every command sets blocking mode at its start, so that
`host`, `mcp` and the Serve lifeline keep their tested blocking threads.
Rejected for that reason: a handling of reads and writes that would block in
each thread, one shared stream helper that waits with `poll`, and one
asynchronous loop. Also rejected: the same change for `host` only, because it
would leave the same fault in `mcp` and Serve.
