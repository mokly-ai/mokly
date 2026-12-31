# CLI Terminal Output

Status: `build` and `publish` with Changes do not report the `Preparing catalogues` phase yet. The view pass progress and timings item (`plans/follow-ups/view-pass-progress-and-timings.md`) adds it.

## Scope

This contract defines the user-visible terminal behaviour of the `mokly` CLI
for `serve`, `build`, and `publish`: reporter selection, rich progress, plain
compatibility, warnings, errors, watched Serve events, the cache directory
line, and interactive shortcuts. It does not change HTTP errors, the error
messages themselves, the static output, or timing records. The exact plain
command strings, the cancellation and transport copy, the rich error headlines
and hints, and the exit statuses are in the
[terminal compatibility contract](./mokly-terminal-errors.md).

## Output Mode

Every invocation selects one reporter before command work starts:

1. `--debug-timings` always selects plain mode.
2. `MOKLY_OUTPUT=plain` selects plain mode.
3. `MOKLY_OUTPUT=rich` selects rich mode, including through a pipe.
4. `MOKLY_OUTPUT=json` selects the [JSON reporter](./mokly-serve-reporter.md#json-reporter) when the command is Serve.
5. A nonempty `CI` value selects plain mode.
6. Otherwise, a TTY stdout selects rich mode and any other stdout selects plain.

Unknown `MOKLY_OUTPUT` values have no effect. For the other commands, for help
and version, and for a command line that fails to parse, `json` has no effect,
like an unknown value. Mode selection does not control colour. Help and version use
the [fixed bytes](./mokly-terminal-help.md) in either mode and render no progress.
Plain mode is the automation contract. Rich mode is the interactive developer experience.
Stdin is never claimed in plain mode, unless a host asks for a [lifeline](./mokly-serve-reporter.md#lifeline).

## Colour, Glyphs, And Width

Rich styling is emitted only when the stream is a TTY that supports it.
`NO_COLOR` disables it, and `FORCE_COLOR` enables it. Success glyphs are green
when colour is supported and unstyled otherwise. Plain mode never emits styling.

Modern terminals use these glyphs:

| Meaning              | Glyph |
| -------------------- | ----- |
| Success              | `✔`   |
| Failure              | `✖`   |
| Warning              | `!`   |
| Rebuild              | `↻`   |
| Reload               | `⟳`   |
| Configuration reload | `↺`   |
| Git evidence refresh | `⟲`   |

A Windows console without Windows Terminal or a known terminal host uses
ASCII: `+`, `x`, `!`, `R`, `L`, `C`, and `G`. The spinner uses Braille frames
in modern terminals and `|`, `/`, `-`, `\\` in the fallback.

Rich lines are bounded by stdout's positive `columns` value, or 80 columns
when unavailable. Mokly counts display columns, preserves complete ANSI
sequences, and truncates with one ellipsis where possible. A shortened styled
line ends with a full reset. Authored paths are repository-relative when possible.
Recovery lines are never truncated, so that the user can act on them: the hint
line of each [rich error](./mokly-terminal-errors.md#rich-errors), and each
backup, reservation, or retained private output path, on its own detail line.
These paths are relative to the current directory when inside it, otherwise
absolute. The [printed path form](./mokly-terminal-paths.md) and token redaction still apply.

## Spinner Lifecycle

One reporter owns both terminal streams. It renders at most one in-place
[spinner line](./mokly-terminal-progress.md#progress-row), advances it every 80 milliseconds, and never hides the cursor.
Every in-place frame begins with `\r\x1b[2K` (carriage return and ANSI
erase-line) before writing its new bounded label, including a timer frame and
an immediate phase-label update, so a shorter label replaces every character
of a longer one. Before any event, warning, diagnostic, error, or success
line, the reporter performs the same erase. Completing a phase replaces the
spinner with one durable line; failing or abandoning a phase clears it first.
Shutdown always clears the timer and the current line. The `Comparing with <base>` and
`Preparing catalogues` labels also name the current [comparison step](./mokly-terminal-steps.md#comparison-steps).

Rich output forced through a non-TTY pipe animates no progress frames. Its
starting line and durable completion lines stay observable and deterministic.

Durations below one second use rounded milliseconds, such as `312ms`. Durations
from one second through 59.9 seconds use one decimal place, such as `4.9s`.
Longer durations use whole minutes and zero-padded seconds, such as `2m 03s`.
Watch timestamps use the local `HH:mm:ss` clock.

## Serve Layout

Rich Serve begins with the installed version, the comparison base, and the
config path, followed by its stable URL in a compact bordered panel. The
panel contains only the address so it stays the primary action; watch state
and shortcut guidance are dim secondary copy beneath it. Serve installs its
`SIGINT`, `SIGTERM`, and `SIGHUP` handling before it writes the ready layout
or opens the browser, so an immediate interrupt closes Serve cleanly.

```text
  mokly 0.10.0                          comparing against origin/main
  examples/basic/mokly.config.json

  ┌─────────────────────────┐
  │  http://127.0.0.1:4175  │
  └─────────────────────────┘
  watching sources and styles · press h for shortcuts
```

The borders are cyan and the middle URL line is bold cyan when colour is
enabled. Borders use the Unicode box glyphs shown above and fall back to `+`,
`-`, and `|` on consoles that use the ASCII glyphs. The panel contracts to
the available terminal width and truncates a long address with an ellipsis
without breaking its border. `--no-watch` replaces the secondary description
with `snapshot`; shortcut guidance appears only when watched Serve owns an
interactive stdin. Serve then reports its lifecycle boundaries:

```text
  ✔ Catalogue ready · 96 screens · 12 pages · 18 components            4.9s
  ◐ Comparing with origin/main…
  ✔ Changes ready · 5 changes · 1 moved · 2 ignored-only              3.6s
```

Counts come from the catalogue model, include saved variants in their parent's kind, and omit zero-valued kinds.
Unavailable Changes says `! Changes unavailable` with its reason and keeps All browsable. The next comparison does not print an equal error again.
Base diagnostics follow [base preparation](./mokly-base-preparation.md#shared-render-runtime).
Serve reports each state's
[build warnings](./mokly-build-warnings.md) immediately before
`Catalogue ready`; later renders print only new warnings, and the `base-dependencies`
warning of the [comparison contract](./mokly-comparison.md#sides) prints before
`Changes ready`. `Changes ready` reports the
[Changes count](./mokly-catalogue-changes.md#changes-count) as `<n> changes`,
then nonzero `<n> moved` and `<n> ignored-only` counts. Ignored-only counts
entries by aggregate state. Zero counts omit their segment, except `0 changes`.
Counted nouns use singular for one, including `1 change` and `2 changes`.

Accept resource failures keep Serve running. At the first failure of each
backoff period, the reporter writes `! Serve cannot accept connections: {reason}. Retrying.`
to stderr. Repeated failures in that period are silent. The first accepted
connection writes `! Serve can accept connections again.` to stderr.
Both modes use these lines. Rich mode applies its width and colour rules.

Watched actions use one durable line after the action settles:

```text
  12:04:31  ↻ specs/home.screen.html         rebuilt                   312ms
  12:04:40  ⟳ styles/theme.css               reloaded
  12:05:02  ↺ mokly.config.json              config reloaded           1.8s
  12:05:20  ⟲ origin/main moved              comparing again
```

At most three repository-relative paths are joined with commas; additional
paths become `+<n> more`. The action words are `rebuilt`, `reloaded`,
`config reloaded`, and `comparing again`. A coalesced burst keeps every
observed candidate path even when its strongest action subsumes the others.

A manual action uses `manual rebuild` as its path label.
Event loss prints `Watch notifications were lost. Rescanning catalogue inputs.`
Rich mode prefixes `!`; plain mode prefixes `[mokly/warning]`.
A changed `repoRoot` prints this diagnostic before module evaluation:

```text
[mokly/build-invalid] repoRoot changed. Restart Serve to apply this setting.
```

A failed watched action keeps the last-good catalogue and renders:

```text
  12:05:31  ✖ specs/home.screen.html
            specs/home.screen.html:12:5 [mokly/html-element] unknown element ui-hero
            The last good catalogue is still being served.
```

Plain watched failures retain the [plain error form](./mokly-terminal-errors.md#plain-compatibility).
The sidecar's standard error is routed through the reporter as diagnostic
lines, so consumer output cannot corrupt a spinner.

## Cache Directory

The [cache output contract](./mokly-terminal-cache.md) owns the directory line and the cache warnings.

## One-Shot Commands

Rich `build` and `publish` report only the phases they perform, with outcome-oriented
labels: `Loading configuration`, `Preparing catalogues`, `Rendering catalogue`,
`Comparing with <base>`, `Writing static output`, `Preparing upload`, and
`Uploading catalogue`. Ready and unavailable Changes end with the measured duration.
The rich spinner also shows render counts, and plain `build` and `publish`
print progress lines, as the [progress contract](./mokly-terminal-progress.md)
defines.

While `Uploading catalogue` runs an exchange round with a nonempty `missing`
set, its spinner label becomes
`Uploading <n> of <total> <file/files> · <size>`. The
[exchange accounting rule](./mokly-upload-exchange.md#accounting-and-output)
defines all three values. No progress label is shown for empty `missing`. The
label uses `file` only when `<total>` is one, whole bytes below 1 KiB and one
decimal place from KiB upward:

```text
Uploading 0 of 1 file · 312 B
Uploading 2 of 4 files · 4.1 KiB
```

Each completion updates the label; a forced-rich pipe shows only the starting
line and the durable completion line. Completion summaries are:

```text
  ✔ Built Mokly to mokly-static · 278 files (5.9s)
  ✔ Published Mokly catalogue · 1 file uploaded, 0 unchanged (9.3s)
  ✔ Published Mokly catalogue · 12 files uploaded, 266 unchanged (9.3s)
  ✔ Mokly catalogue already published for this commit (2.1s)
```

`build` names its output directory relative to the repository and follows its summary with the unstyled guidance
`Deploy this directory at your site's root with your hosting provider.`
Publish follows its summary with the receiver's viewer URL on its own unstyled
line when the completion response supplied an accepted URL, and adds nothing
otherwise. The [viewer URL rule](./mokly-upload-exchange.md#complete)
defines an accepted URL. The counted summary uses `file` only
for one uploaded marker entry; zero and every other count use `files`.
`unchanged` has no following noun. The already-published summary replaces the
counted one only when Complete returns `200`.

## Warnings And Strict Mode

The [build warnings contract](./mokly-build-warnings.md) owns warning order,
the exact stderr formats, and `--strict`. `build` and `publish` print their
warnings once, before the summary or the failure. With `--strict`, they fail on
[counted warnings](./mokly-build-warnings.md#strict-mode) with `build-invalid`
before installation or upload. `serve` refuses `--strict` with `cli-invalid`.

## Interactive Controls

Shortcuts are available only for rich watched Serve with readable stdin:

| Key    | Action                                                                                          |
| ------ | ----------------------------------------------------------------------------------------------- |
| `o`    | Open the served URL in the default browser.                                                     |
| `r`    | Enqueue a rebuild through the serialized watch-action queue.                                    |
| `c`    | [Clear the terminal](./mokly-terminal-progress.md#progress-row) and reprint the header and URL. |
| `h`    | Print the shortcut list.                                                                        |
| `q`    | Close Serve cleanly.                                                                            |
| Ctrl+C | Close Serve cleanly.                                                                            |

Unknown keys are ignored. Raw mode is enabled only for TTY stdin and its prior
state is restored on close. Mokly stops reading stdin during shutdown so a
piped or spawned process cannot be kept alive by shortcuts.

`serve --open` invokes the same browser opener once, after the URL is ready.
It works with `--no-watch`; the flag is rejected for other commands. macOS
uses `open`, Linux uses `xdg-open`, and Windows uses `cmd.exe /d /s /c start "" <url>`,
detached with ignored stdio. The [program lookup rule](./mokly-program-lookup.md) finds
each opener program. A launch failure is a warning and does not stop Serve.
