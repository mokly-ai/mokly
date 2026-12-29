# CLI Progress

Status: `build` and `publish` with Changes do not print the four phases and the lines after a base failure that this page gives yet. They run the base preparation and the view pass under `Comparing with <base>`, and the view pass shows no count. The view pass progress and timings item (`plans/follow-ups/view-pass-progress-and-timings.md`) prints the phases, the count, and those lines.

This contract defines the progress that `build` and `publish` report while
they run: the phases, the counts, the plain progress lines, and the redraw
mode. It also defines the [progress row](#progress-row) of `serve`, `build`, and
`publish`. The [terminal output contract](./mokly-terminal-output.md) owns the
output modes, the spinner line, the phase labels, and the duration format.

## Scope

Only `build` and `publish` report progress. Serve shows no render count and
prints no progress line. Its comparison spinner uses the
[progress row](#progress-row).

Decision: Serve prints no progress lines. Rejected: progress lines in Serve,
because Serve compares again after each change, so its lines would fill the
terminal.

## Phases

A `build` or `publish` with Changes reports these phases after
`Loading configuration`, in this order:

1. `Preparing catalogues` covers the head preparation and then the
   [base preparation](./mokly-base-preparation.md). It shows the base steps
   `reading base catalogue`, `extracting base sources`, and
   `installing base dependencies`.
2. `Rendering catalogue` starts when the [view pass](./mokly-build-pass.md)
   starts. It covers the view pass and the closing validation of both sides,
   and it shows the [render count](#counts) of the view pass. Its end line
   waits for the result of the
   [base failure policy](./mokly-base-preparation.md#shared-render-runtime).
3. `Comparing with <base>` shows the step `finding changes`. It covers the
   catalogue-wide comparison and the work after it. The Changes line ends it.
4. `Writing static output` covers the closing writes.

A build without Changes reports `Rendering catalogue` with its render count
after `Loading configuration`, and then `Writing static output`. `publish`
then reports its upload phases. The
[comparison steps](./mokly-terminal-steps.md#comparison-steps) give the words
of each step.

When the base failure policy makes Changes unavailable after a failure in the
base preparation, the `Changes unavailable` line ends `Preparing catalogues`
in place of its end line. `Rendering catalogue` then renders the head with its
count, as in a build without Changes. When the policy makes Changes
unavailable after a failure in the view pass or in its closing validation, the
`Changes unavailable` line follows the end line of `Rendering catalogue`. When
the policy fails the command, no `Changes unavailable` line prints. After a
failure in the base preparation, `Preparing catalogues` has no end line.
After a failure in the view pass or in its closing validation,
`Rendering catalogue` has no end line.

Decision by Cal on 2026-12-04: a build with Changes reports these four phases,
so each end line measures the work that it names, and builds with Changes keep
the `Rendering catalogue` line of builds without Changes. Rejected:
`Rendering catalogue` for the head preparation, the base preparation, and the
view pass, which shows the base steps under that label; one
`Comparing with <base>` phase for all work after the configuration, with a step
for each part, which times the whole view pass and the head preparation
failures under that phase, and needs a second phase, `Rendering catalogue`,
when the base preparation makes Changes unavailable; and `Rendering catalogue`
for the head preparation alone, with the base preparation and the view pass
under `Comparing with <base>` and its step `rendering base catalogue`, whose
words name the wrong work.

## Counts

A count belongs to one pass: the renders of `Rendering catalogue`, or one Plan
round of the upload. In a build with Changes, one render count totals the head
and the base documents of the view pass. A build without Changes counts its
head documents, and so does a build whose base preparation makes Changes
unavailable. When the base failure policy makes Changes unavailable after a
failure in the view pass or in its closing validation, no second count shows.

Decision: one render count totals both sides of the view pass. Rejected: a
count for each side, on two lines at once, because the progress shows one phase
line at a time, or on one line, because the window keeps both sides within a
few views of each other, so a second count adds length and no information.

A render count counts each rendered document once, out of the total documents
of its pass. A document that takes the render of the other side counts when
its read ends. The count updates as documents finish, and it never goes back
within a pass. A document that fails to render or that an interrupt cancels
does not count. Bundling and graph preparation show no count, because the
total is not known yet. A render count says `document` when its total is one
and `documents` otherwise, such as `3120 of 11030 documents`.

The upload count is the upload label of
[one-shot commands](./mokly-terminal-output.md#one-shot-commands), and the
[exchange accounting](./mokly-upload-exchange.md#accounting-and-output)
defines its values.

## Rich Spinner

Rich output adds a `·` separator and the render count to the spinner label of
`Rendering catalogue`. A space comes before and after each separator:

```text
  ⠋ Rendering catalogue · 3120 of 11030 documents
```

The count never reaches a durable line. A forced-rich pipe does not animate,
so it shows no count, only its start and end lines.

## Plain Lines

Plain `build` and `publish` print progress lines on stdout in every run, also
with `--debug-timings`. Each line is the rich wording without the indent, the
spinner, the glyphs, and colour, so plain stdout holds `…` and `·`.

| Line  | Prints when                                | Example                                         |
| ----- | ------------------------------------------ | ----------------------------------------------- |
| Start | A phase starts                             | `Rendering catalogue…`                          |
| Step  | A comparison step starts                   | `Preparing catalogues · reading base catalogue` |
| Count | The count schedule below lets it print     | `Rendering catalogue · 3120 of 11030 documents` |
| End   | The phase ends, when the next phase starts | `Rendering catalogue (4m 12s)`                  |

A start line is the phase label and `…`. A step line is the phase label, a
`·` separator, and the words of the step. A render count line adds a `·`
separator and the count to the phase label. An upload count line is the upload
label, such as `Uploading 2 of 26 files · 4.1 KiB`. An end line is the phase
label and its duration in parentheses.

`Comparing with <base>` ends with its Changes line instead of an end line:
`Changes ready · <n> changes · <n> moved · <n> ignored-only (<duration>)`, with
the counts rule of the [Serve layout](./mokly-terminal-output.md#serve-layout).
The line `Changes unavailable · <reason> (<duration>)` prints at the place that
the [phases](#phases) give. The last phase ends with the result line of the
command instead of an end line. A phase that fails or is cancelled has no end
line.

A count line prints at most once every 10 seconds, only when its count
changed, and the first one 10 seconds after its pass starts.

The end lines hold durations, and the count lines depend on time, so plain
stdout can differ from run to run. The exact plain strings of the
[compatibility contract](./mokly-terminal-errors.md#plain-compatibility) keep
their form and their place. A cache line that waits prints at the place that
the [cache directory rule](./mokly-terminal-cache.md#cache-directory) gives.
Warnings and errors keep their stream and their form. A failed command writes
no progress line after its error. The
[compatibility contract](./mokly-terminal-errors.md#plain-compatibility) gives
the place of the timing and diagnostic lines around the error.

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
`--debug-timings` turns redraw and rich output off so that in-place frames
cannot interleave with timing records.

In redraw mode the CLI ends each start, step, and count line with a carriage
return instead of a newline. It ends each end line, the Changes line, and every
other stdout line with a newline. So a reader that applies carriage returns
shows one line for each phase. A count line then prints at most once every 3
seconds, only when its count changed, and the first one 3 seconds after its
pass starts. Before it writes a line to stderr, the CLI ends an open redraw line
with a newline, so that the stderr line shows below it. When stdout is a
terminal, the text that replaces an open redraw line begins with `\x1b[2K`
(ANSI erase-line), so a shorter line replaces every character of a longer one,
and each line that ends with a carriage return is cut to the terminal width, as
the [progress row](#progress-row) gives. After the terminal got narrower,
`\x1b[J` (ANSI erase-below) follows the erase-line, because the terminal can
wrap the open line onto more rows.

Decision: plain output redraws only with the variable. Rejected: redraws by
default, because scripts read plain stdout line by line.

Decision: a count redraws at most once every 3 seconds, the poll interval of
the Mokly Cloud build card. Rejected: once a second, because the card shows
nothing more, and each redraw costs one stored log chunk.

## Progress Row

The rich spinner and the redraw mode of a terminal keep the progress line on one
row, because an ANSI erase-line clears one row only. Before each write of that
line, the CLI reads the terminal width and cuts the line to it. So the line
follows a terminal that gets narrower or wider during the command. When the
terminal gives no width, the CLI uses the width from the start of the command. A
failed read or write of the terminal does not fail the command.

A Windows console acts on ANSI sequences only in virtual terminal processing, and
prints them as text in its other mode. That other mode also wraps a full row
before the carriage return that ends it. The CLI turns virtual terminal processing
on for each write that holds an ANSI sequence or a carriage return, on stdout and
on stderr. It gives the console its
own mode back after the write, and before it ends the process. A console can
refuse the mode. Then rich output prints the lines of a forced-rich pipe, redraw
mode prints plain lines, and only `FORCE_COLOR` turns on colour.

Decision: the CLI changes the console mode for one write. Rejected: one change
for the whole command, because the mode belongs to the console, so child
processes would find it, and a stopped command would leave it behind.
