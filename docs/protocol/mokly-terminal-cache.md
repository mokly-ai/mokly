# Cache Output

Status: A `build` or `publish` with Changes does not report the `Preparing catalogues` phase yet. It runs its head preparation in the `Rendering catalogue` phase, so its cache line waits while that phase runs. The [view pass progress and timings item](../../plans/follow-ups/view-pass-progress-and-timings.md) moves the head preparation, and the wait with it, to `Preparing catalogues`.

The [terminal output contract](./mokly-terminal-output.md) owns modes and width.

## Cache Directory

The first time a command opens the base-side extraction cache, the dependency
install cache, the bundle cache, or the
[render store](./mokly-render-store.md) of the
[cache contract](./mokly-base-cache.md), it writes one line that names the
directory. All four caches share this line. In a `build` or `publish`
without Changes, the line waits while the `Rendering catalogue` phase runs.
The command writes the line before the next phase starts, or when rendering
passes validation, whichever comes first. In a `build` or `publish` with
Changes, the line waits until the head preparation ends, in the
`Preparing catalogues` [phase](./mokly-terminal-progress.md#phases). A cache
that opens later writes the line at once. A failure or a cancellation while
the line waits drops it. While Serve
starts, the line also waits. Serve writes it after its ready output: the
listening line of the [compatibility contract](./mokly-terminal-errors.md) in
plain mode, or the URL panel of the
[Serve layout](./mokly-terminal-output.md#serve-layout) in rich mode. A Serve
start that fails or is cancelled before that output drops the line. After the
ready output, Serve writes the line at once, and so does every command outside
these waits.
Rich mode prints it dimmed before
the next durable line; plain mode prints the exact string of the
compatibility contract on stdout. The line appears at most once per process
and names the directory so a reader can delete it, which is always safe.
Decision: in `build` and `publish`, the line waits only during the head work
that comes before any base work, so a build that fails there writes no cache
line, and the base caches keep their timing. In a build with Changes, that
work is the head preparation, because the base caches open after it and before
the head renders. A wait
until validation for every cache was rejected, because it moves the line of
the base caches and drops it when a later step fails. A deferring reporter
for each cache kind was rejected, because each new kind then needs its own
wiring. A line after the whole command and a buffer of all plain stdout were
rejected, because they delay or hold unrelated output.
Decision: a startup line of Serve waits for the ready output, so a failed start
writes no cache line. The line then follows the ready output on the same stream
in every reporter mode, the [JSON reporter](./mokly-serve-host.md#json-reporter)
included. A line at once was rejected, because Serve opens the render store
before it listens.

```text
  cache ~/.cache/mokly/3f9c1a…
```

## Cache Warnings

The bundle cache and the [render store](./mokly-render-store.md#faults) write
one warning line on stderr in each of these cases:

| Case                                                                    | Warning                                                              |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Mokly reads a damaged, unreadable, or foreign entry of the bundle cache | `A cached JavaScript bundle could not be reused. Bundling it again.` |
| The bundle cache directory is unusable, at most once per process        | `The JavaScript bundle cache is unavailable. Bundling without it.`   |
| Mokly reads a damaged, unreadable, or foreign entry of the render store | `A cached document could not be reused. Rendering it again.`         |
| The render store directory is unusable, at most once per process        | `The rendered document cache is unavailable. Rendering without it.`  |

Rich mode prefixes `!`, and plain mode prefixes `[mokly/warning]`. The command
then compiles the bundle or renders the document, and continues. A cache warning is not a
[build warning](./mokly-build-warnings.md), so `--strict` does not count it.
Decision: a cache failure warns and the command continues. Failing the command
was rejected, because cache faults must not fail a command. A
record in the timing output alone was rejected, because the user then cannot
see the failure.
