# Serve Reporter And Lifeline

This continues the [Serve host origin contract](./mokly-serve-host.md). It
defines how a host program reads the state of Serve and ties the life of
Serve to its own.

## JSON Reporter

Serve has a JSON reporter mode for a host program that supervises Serve. It
is a third reporter mode beside plain and rich. Decision: a reporter mode, not
a writer beside the selected reporter, because one reporter owns both
terminal streams.

`MOKLY_OUTPUT=json` selects the JSON reporter when the command is Serve, under
the [output mode rules](./mokly-terminal-output.md#output-mode). Decision: an
environment value, not a Serve flag, because it follows the existing
selection model and keeps the rule that `--debug-timings` always selects plain
mode.

In the JSON reporter mode, stdout carries only the JSON lines. Stderr carries
what plain mode writes to stderr. It also carries each line that plain mode
writes to stdout, in its plain form.

Serve writes these lines, with exactly these fields:

| Line                                                   | Meaning                   |
| ------------------------------------------------------ | ------------------------- |
| `{"state":"listening","url":"http://127.0.0.1:43127"}` | Serve listens at `url`    |
| `{"state":"ready"}`                                    | Browse is available       |
| `{"state":"failed"}`                                   | Serve exits with status 1 |
| `{"state":"stopped"}`                                  | Serve exits with status 0 |

`url` is the loopback URL of the plain listening line, with the real port. So
a host that passed port 0 learns the port. `ready` means that Browse is
available, as
[startup and completeness](./mokly-on-demand.md#startup-and-completeness)
defines. A failure writes its diagnostics to stderr in the
[plain error form](./mokly-terminal-errors.md#plain-compatibility), not in the
`failed` line.

`listening` and `ready` come at most once each, in that order. The last line
is `failed` or `stopped`, unless the process crashes or a signal kills it. A
[`cli-invalid`](./mokly-terminal-errors.md) failure writes no JSON line,
because Serve refuses its options and environment values before it starts. A
host ignores a line with an unknown `state`, and it ignores an unknown field,
so that a later version can add both.

Each line is one complete JSON object followed by LF, and it is at most
1,024 bytes with its LF. A host may drop a longer line. Serve flushes stdout
after each line.

Serve keeps its `SIGINT`, `SIGTERM`, and `SIGHUP` handling in every reporter
mode, so a host program stops Serve cleanly with a signal.

## Lifeline

A host program opts in to a lifeline with `MOKLY_LIFELINE=stdin` and gives
Serve the read end of a pipe as its standard input. It keeps the write end open
while Serve should run, and it gives the write end to no other process.

When a read from standard input returns end-of-file or fails, Serve stops as on
`SIGTERM`: the same [shutdown](./mokly-runtime.md#shutdown), the `stopped` line
in the JSON reporter mode, and exit status 0. Serve ignores the bytes that it
reads. So Serve and its sidecars end with the host, also after a `SIGKILL`.

The lifeline works on Linux and macOS, in every reporter mode. Serve watches
its standard input from before it reports the listening URL. It does not pass
`MOKLY_LIFELINE` to its child processes. The `mokly` npm launcher passes its
standard input to the native binary unchanged.

An unset or empty `MOKLY_LIFELINE` gives no lifeline. When Serve cannot use the
value, it runs without a lifeline and writes one warning to stderr before the
listening line. The [Serve layout](./mokly-terminal-output.md#serve-layout) sets
its form. Plain mode and the JSON reporter mode prefix it with `[mokly/warning]`:

| Cause                                                                            | Warning                                                                               |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| A value other than `stdin`                                                       | `MOKLY_LIFELINE must be stdin. Serve runs without a lifeline.`                        |
| Standard input that is not a pipe or a socket, such as a terminal or `/dev/null` | `MOKLY_LIFELINE=stdin needs a pipe as standard input. Serve runs without a lifeline.` |
| A value that is not empty, on Windows                                            | `MOKLY_LIFELINE does not work on Windows. Serve runs without a lifeline.`             |

Decision: standard input, not an extra file descriptor, because a host program
in any language can give a child a pipe as standard input. Java's
`ProcessBuilder` and .NET's `Process` cannot pass an extra descriptor.
Decision: an environment value, not a Serve option, because a CLI without the
rule ignores an unknown variable and still serves, but refuses an unknown
option with `cli-invalid`. Decision: a warning, not a `cli-invalid` refusal,
because Serve without a lifeline still serves, as for a host that gives none.

## Related Docs

- [Serve host origin](./mokly-serve-host.md)
- [CLI terminal output](./mokly-terminal-output.md)
