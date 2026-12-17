# Serve Lifeline

A lifeline ties the life of Serve to the life of the host program that starts
it. This page gives its rules. [Serve host origin](./mokly-serve-host.md)
gives the other rules of a host program that starts Serve.

## Pipe

A host program opts in to a lifeline with `MOKLY_LIFELINE=stdin` and gives
Serve the read end of a pipe as its standard input. It keeps the write end open
while Serve should run, and it gives the write end to no other process.

When a read from standard input returns end-of-file or fails, Serve stops as on
`SIGTERM`: the same [shutdown](./mokly-runtime.md#shutdown), the `stopped` line
in the [JSON reporter](./mokly-serve-host.md#json-reporter) mode, and exit
status 0. Serve ignores the bytes that it reads. So Serve and its sidecars end
with the host, also after a `SIGKILL`.

Serve reads the lifeline in blocking mode, also from a nonblocking pipe, as
[Mokly standard streams](./mokly-standard-streams.md) says. So an empty pipe
does not stop Serve.

The lifeline works on Linux and macOS, in every reporter mode. Serve watches
its standard input from before it reports the listening URL. It does not pass
`MOKLY_LIFELINE` to its child processes. The `mokly` npm launcher passes its
standard input to the native binary unchanged.

Decision: standard input, not an extra file descriptor, because a host program
in any language can give a child a pipe as standard input. Java's
`ProcessBuilder` and .NET's `Process` cannot pass an extra descriptor.
Decision: an environment value, not a Serve option, because a CLI without the
rule ignores an unknown variable and still serves, but refuses an unknown
option with `cli-invalid`.

## Warnings

An unset or empty `MOKLY_LIFELINE` gives no lifeline. When Serve cannot use the
value, it runs without a lifeline and writes one warning to stderr before the
listening line. The [Serve layout](./mokly-terminal-output.md#serve-layout) sets
its form. Plain mode and the JSON reporter mode prefix it with `[mokly/warning]`:

| Cause                                                                            | Warning                                                                               |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| A value other than `stdin`                                                       | `MOKLY_LIFELINE must be stdin. Serve runs without a lifeline.`                        |
| Standard input that is not a pipe or a socket, such as a terminal or `/dev/null` | `MOKLY_LIFELINE=stdin needs a pipe as standard input. Serve runs without a lifeline.` |
| A value that is not empty, on Windows                                            | `MOKLY_LIFELINE does not work on Windows. Serve runs without a lifeline.`             |

Decision: a warning, not a `cli-invalid` refusal, because Serve without a
lifeline still serves, as for a host that gives none.
