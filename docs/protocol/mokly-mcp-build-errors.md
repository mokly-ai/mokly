# Mokly MCP Build Errors

This page gives the rules of the `build_errors` tool of the
[Mokly MCP server](./mokly-mcp.md), and the rebuild line that its other tools
can add to their answers.

## Wait

The `build_errors` tool takes no arguments. It reads the
[build state](./mokly-serve-build-state.md) of serve with
[the read rules of the index](./mokly-mcp.md#index-reads), about four times
each second, until serve settles: no rebuild waits or runs, and no view waits
for its first render. It answers when serve stays settled for one second: a
read that starts at least one second after the first settled answer, with the
same newest rebuild, finds serve still settled. The wait ends after 60
seconds, also while a read still runs. A reply that the tool received before
then still counts, so the answer can come a moment later, while the tool
decodes that reply and writes its answer. While serve answers 503, it is not
ready, and the tool reads on.

Decision 2200 F chose a tool that waits until serve settles. A tool that reads
once was rejected, because it can report a success for an edit that serve has
not taken. Decision: one quiet second, because serve counts a change only
after its watcher reports the change, so a read right after an edit can show
the state before the edit. The second counts to the start of a read, because
serve takes its state when it handles the read, and a slow answer can carry an
older state. Decision: 60 seconds, so that a turn does not wait without end
for a large catalogue. A reply that came before the limit counts, because it
holds a state that serve took before the limit.

## Answer

The answer is one JSON text. `settled` tells whether serve settled before the
limit. `revision`, `rebuild`, `failedRebuild`, `failedViews` and
`pendingViews` are those of the build state that the tool read last. A serve
with no failure answers with no `failedRebuild` and an empty `failedViews`.

Each diagnostic text in the answer holds at most 8,000 characters, its mark
included. A longer text keeps as many of its first characters as fit, and ends
with the mark " … {n} more characters", where `{n}` counts the characters that
it leaves out.

The JSON text of one answer holds at most 50,000 characters. When the state
does not fit, the answer keeps the diagnostics of the failed rebuild, then the
failed views, then the pending views, each in its order, while they fit. It
then adds `omitted`, the number of the other diagnostics and views, and
`hint`:

- "Fix the errors of this answer, then call build_errors again." when the
  answer leaves out a diagnostic or a failed view, and holds at least one.
- "The first error of serve does not fit in this answer. To check the
  catalogue, run npx mokly build --strict --no-changes --out {folder}, with a
  folder that Git ignores." when the answer leaves out a diagnostic or a
  failed view, and holds none.
- "More views wait for their first render. Call build_errors again to wait
  for them." when it leaves out only pending views.

Decision: a bound for each diagnostic, so that one long error leaves room for
the others. Decision: a hint that names the strict build when the answer holds
no error, because a later error never passes an earlier one.

## Errors

| Case                                 | Text                                                                                                                                                                                    |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Serve does not answer                | Serve did not answer at {origin}: {cause}.                                                                                                                                              |
| Serve answers 404                    | This serve cannot report build errors, because it has no build state. To check the catalogue, run npx mokly build --strict --no-changes --out {folder}, with a folder that Git ignores. |
| Serve answers 503 until the limit    | Serve was not ready in 60 seconds.                                                                                                                                                      |
| Serve answers another status not 200 | Serve answered {status} for its build state.                                                                                                                                            |
| Another build state version          | Serve gives build state version {n}; this Mokly reads version {supported}.                                                                                                              |
| A build state that is not valid      | Serve gave a build state that this Mokly cannot read: {cause}.                                                                                                                          |

`{folder}` stays in the hint and in the table as written, as in the
[picture errors](./mokly-mcp-pictures.md#picture-errors), and `{supported}` is
the Serve build state version of the
[format inventory](./mokly-format-versions.md#version-inventory). Decision: a
404 is an error that names the shipped check, never an answer with no errors,
because the serve of a checkout can be a Mokly release without the route.

## Rebuild Line

`list_entries` and `render_entry` read the build state once, with no wait,
after their own reads. Their answer ends with one more text when the newest
rebuild has one of these states:

- `failed`: "Serve's newest rebuild {n} failed, so this shows the last good
  catalogue. Call build_errors for each error. The first error: {error}"
  `{error}` is the first line of the first diagnostic of the failed rebuild,
  cut as a diagnostic of [Answer](#answer) is cut. The text ends
  with it, so that the server adds nothing after the words of serve but the
  mark of a cut. Without a diagnostic, the text ends with "for each error."
- `waiting` or `running`: "Serve's rebuild {n} has not finished, so this can
  show the catalogue before the newest edit. Call build_errors to wait for
  it."

A read that fails, and a serve without the route, add no text.

Decision: one line in both tools, because a picture of the last good
catalogue otherwise looks like the result of the edit. Decision: the line of
the newest rebuild, because an older failure that a waiting rebuild can
repair would otherwise read as the result of the repair.
