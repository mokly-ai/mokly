# CLI Progress

Status: The CLI counts no rendered documents, prints no progress lines, and has no redraw mode yet. The [render counts milestone](../../plans/build-log-progress.md#milestone-3-render-counts) adds the counts, and the [progress lines milestone](../../plans/build-log-progress.md#milestone-4-progress-lines-spinner-counts-and-redraws) shows them and adds the lines and the redraw mode.

This contract defines the progress that `build` and `publish` report while
they run: the counts, the plain progress lines, and the redraw mode. The
[terminal output contract](./mokly-terminal-output.md) owns the output modes,
the spinner line, the phase labels, and the duration format.

## Scope

Only `build` and `publish` report progress. Serve shows no render count and
prints no progress line.

Decision: Serve prints no progress lines. Rejected: progress lines in Serve,
because Serve compares again after each change, so its lines would fill the
terminal.

## Counts

A count belongs to one pass: the head render in the `Rendering catalogue`
phase, the base render in the `rendering base catalogue`
[comparison step](./mokly-terminal-steps.md#comparison-steps), or one Plan
round of the upload.

A render count counts each rendered document of its side once, out of the
total documents of that side. It updates as documents finish, and it never
goes back within a pass. Bundling and graph preparation show no count, because
the total is not known yet. A render count says `document` when its total is
one and `documents` otherwise, such as `3120 of 11030 documents`.

The upload count is the upload label of
[one-shot commands](./mokly-terminal-output.md#one-shot-commands), and the
[exchange accounting](./mokly-upload-exchange.md#accounting-and-output)
defines its values.

## Rich Spinner

Rich output adds a `·` separator and the render count to the spinner label of
the head render and of the base render. A space comes before and after each
separator:

```text
  ⠋ Rendering catalogue · 3120 of 11030 documents
  ⠋ Comparing with origin/main · rendering base catalogue · 2050 of 10870 documents
```

The count never reaches a durable line. A forced-rich pipe does not animate,
so it shows no count, only its start and end lines.

## Plain Lines

Plain `build` and `publish` print progress lines on stdout in every run, also
with `--debug-timings`. Each line is the rich wording without the indent, the
spinner, the glyphs, and colour, so plain stdout holds `…` and `·`.

| Line  | Prints when                                | Example                                                 |
| ----- | ------------------------------------------ | ------------------------------------------------------- |
| Start | A phase starts                             | `Rendering catalogue…`                                  |
| Step  | A comparison step starts                   | `Comparing with origin/main · rendering base catalogue` |
| Count | The count schedule below lets it print     | `Rendering catalogue · 3120 of 11030 documents`         |
| End   | The phase ends, when the next phase starts | `Rendering catalogue (4m 12s)`                          |

A start line is the phase label and `…`. A step line is `Comparing with <base>`,
a `·` separator, and the words of the step. A render count line adds a `·`
separator and the count to the phase label of the head render or to the step
line of the base render. An upload count line is the upload label, such as
`Uploading 2 of 26 files · 4.1 KiB`. An end line is the phase label and its
duration in parentheses.

The comparison ends with its Changes line instead of an end line:
`Changes ready · <n> changes · <n> moved · <n> ignored-only (<duration>)`, with
the counts rule of the [Serve layout](./mokly-terminal-output.md#serve-layout),
or `Changes unavailable · <reason> (<duration>)`. The last phase ends with the
result line of the command instead of an end line. A phase that fails or is
cancelled has no end line.

A count line prints at most once every 10 seconds, only when its count
changed, and the first one 10 seconds after its pass starts.

The end lines hold durations, and the count lines depend on time, so plain
stdout can differ from run to run. The exact plain strings of the
[compatibility contract](./mokly-terminal-errors.md#plain-compatibility) keep
their form and their place. A cache line that waits for the head render prints
before the end line of that render. Warnings and errors keep their stream and
their form. A failed command writes no progress line after its error, so its
`[mokly/<code>]` error lines stay last.

Decision: the lines go to stdout. Rejected: stderr, because a log that stores
each second of stdout before the same second of stderr could then show the last
progress line after the result line, and because a warning-free successful
plain command keeps stderr empty.

Decision: the lines are on by default. Rejected: an opt-in, because other CI
logs would then get no progress.

## Redraw Mode

`MOKLY_PROGRESS=redraw` turns on the redraw mode. It acts only in plain output,
and other values have no effect, as for `MOKLY_OUTPUT`. Plain output redraws
only with it, also on a terminal.

In redraw mode the CLI ends each start, step, and count line with a carriage
return instead of a newline. It ends each end line, the Changes line, and every
other stdout line with a newline. So a reader that applies carriage returns
shows one line for each phase. A count line then prints at most once every 3
seconds, only when its count changed, and the first one 3 seconds after its
pass starts. Before it writes a line to stderr, the CLI ends an open redraw line
with a newline, so that the stderr line shows below it.

Decision: plain output redraws only with the variable. Rejected: redraws by
default, because scripts read plain stdout line by line.

Decision: a count redraws at most once every 3 seconds, the poll interval of
the [build card](./cloud/viewer-builds.md#output-and-read-ordering). Rejected:
once a second, because the card shows nothing more, and each redraw costs one
stored log chunk.
