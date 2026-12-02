# Cache Output

Status: `publish` does not write the warnings of the render cache exchange yet. The [stage 2 cache exchange milestone](../../plans/remote-render-cache.md#milestone-5-stage-2-the-cache-exchange-in-mokly-publish) adds them.

The [terminal output contract](./mokly-terminal-output.md) owns modes and width.

## Cache Directory

The first time a command opens the base-side extraction cache, the dependency
install cache, the bundle cache, or the
[render store](./mokly-render-store.md) of the
[cache contract](./mokly-base-cache.md), it writes one line that names the
directory. All four caches share this line. While `build` or `publish`
renders the head catalogue, the line waits. The command writes it before the
next phase starts, or when rendering passes validation, whichever comes
first. A failure or a cancellation while the line waits drops it. While Serve
starts, the line also waits. Serve writes it after its ready output: the
listening line of the [compatibility contract](./mokly-terminal-errors.md) in
plain mode, or the URL panel of the
[Serve layout](./mokly-terminal-output.md#serve-layout) in rich mode. A Serve
start that fails or is cancelled before that output drops the line. After the
ready output, Serve writes the line at once, and so does every other phase.
Rich mode prints it dimmed before
the next durable line; plain mode prints the exact string of the
compatibility contract on stdout. The line appears at most once per process
and names the directory so a reader can delete it, which is always safe.
Decision: the line waits only while the head renders. So a head render that
opens the first cache and then fails writes no cache line, and the base caches
keep their timing. A wait until validation for every cache was rejected,
because it moves the line of the base caches and drops it when a later step
fails. A deferring reporter for each cache kind was rejected, because each new
kind then needs its own wiring. A line after the whole command and a buffer of
all plain stdout were rejected, because they delay or hold unrelated output.
Decision: a startup line of Serve waits for the ready output, so a failed start
keeps stdout empty, and the listening line stays the first line. A line at once
was rejected, because Serve opens the render store before it listens.

```text
  cache ~/.cache/mokly/3f9c1a…
```

## Cache Warnings

The bundle cache, the [render store](./mokly-render-store-entries.md#faults),
and the [render cache exchange](./mokly-render-cache-exchange.md#faults-and-output)
write one warning line on stderr in each of these cases:

| Case                                                                    | Warning                                                                                 |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Mokly reads a damaged, unreadable, or foreign entry of the bundle cache | `A cached JavaScript bundle could not be reused. Bundling it again.`                    |
| The bundle cache directory is unusable, at most once per process        | `The JavaScript bundle cache is unavailable. Bundling without it.`                      |
| Mokly reads a damaged, unreadable, or foreign entry of the render store | `A cached document could not be reused. Rendering it again.`                            |
| The render store directory is unusable, at most once per process        | `The rendered document cache is unavailable. Rendering without it.`                     |
| An entry fault of the render cache exchange, at most once per command   | `A document from the remote render cache could not be reused. Rendering it again.`      |
| A fetch fault of the render cache exchange, at most once per command    | `The remote render cache is unavailable. Rendering without it.`                         |
| An upload fault of the render cache exchange, at most once per command  | `The remote render cache did not take the new documents. The publication is unchanged.` |

Rich mode prefixes `!`, and plain mode prefixes `[mokly/warning]`. The command
then compiles the bundle or renders the document, and continues. After an
upload fault, the command ends as it would without the exchange. A cache
warning is not a [build warning](./mokly-build-warnings.md), so `--strict`
does not count it.
Each warning is a fixed line, so it names no URL, header, response body, or
token.
Decision: a cache failure warns and the command continues. Failing the command
was rejected, because cache faults must not fail a command. A
record in the timing output alone was rejected, because the user then cannot
see the failure.
