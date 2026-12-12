# Mokly MCP Server

Status: The server still refuses an index whose prop schema holds an unknown keyword. [Unknown prop schema keyword fails MCP index reads](../../plans/follow-ups/mcp-index-read-refuses-prop-schema-keyword.md) fixes it.

`mokly mcp` runs the Mokly MCP server on standard input and output. An agent
uses it to check its work against a running serve. The server lists the
entries of the catalogue, makes a picture of one view, and reads the build
errors of serve (decision 176 A).
[`mokly connect`](./mokly-connect-agents.md#mokly-mcp-server) registers the
server for each agent process.

## Command

`mcp` is a hidden command of the MIT CLI. The top-level help and the CLI
guides do not list it. `mokly mcp --help` prints its own help. The command
takes no options of its own. Decision: a hidden command. A listed command was
rejected, because it would change the help and the guides that Mokly ships.

The command runs on Linux and macOS, as `connect` does. On Windows, `mcp` is
not a command. There, `mokly mcp` fails with
[`cli-invalid`](./mokly-terminal-errors.md#rich-errors), as each unknown
command does.

## Serve Origin

`MOKLY_SERVE_ORIGIN` names the serve that the server reads, such as
`http://127.0.0.1:4173`. [Local serve origin](./mokly-connect-agents.md#local-serve-origin)
says how `connect` sets it. The value is an absolute `http:` URL with a host.
It has no user information, no query and no fragment. Its path is empty or
`/`.

The server reads serve at each call and keeps no catalogue state. Each call
therefore sees the newest publication of serve.

Without the variable, or with an empty value, the server still starts and
lists its tools. With an invalid value, the server also starts and lists its
tools. Each tool call then answers a tool error with one of these texts:

| Case                        | Text                                                                                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No variable, or empty value | MOKLY_SERVE_ORIGIN is not set, so the server cannot reach serve. mokly connect sets it. Or set it to the address of a running mokly serve, such as http://127.0.0.1:4173. |
| An invalid value            | MOKLY_SERVE_ORIGIN must be an http: origin, such as http://127.0.0.1:4173.                                                                                                |

Decision: the server starts without a valid origin. A failed start was
rejected, because `connect` leaves the variable out when it cannot open its
origin, and a tool error tells the agent why.

The server trusts the process that answers on the serve origin. A
`MOKLY_SERVE_ORIGIN` that a person sets must name a port that only the user of
the server holds. Decision: trust the origin, because `connect` holds the port
of its origin for its whole run. A check of the process that answers was not
chosen for now.

## Index Reads

Each call reads the catalogue index from the
[viewer namespace](./mokly-viewer-namespace.md#paths-and-single-ownership) of
the serve origin. A read has a limit of 30 seconds. It follows no redirect and
uses no proxy.

The server accepts only the index version of its own release, which the
[format inventory](./mokly-format-versions.md#version-inventory) gives. It
ignores unknown fields. Decision: ignore unknown fields, as the viewer does,
because the serve of a checkout can be another Mokly release with an added
optional field. A strict read was rejected for that reason.

| Case                           | Text                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------ |
| Serve does not answer          | Serve did not answer at {origin}: {cause}.                                     |
| Serve answers a status not 200 | Serve answered {status} for its catalogue index.                               |
| Another index version          | Serve gives catalogue index version {n}; this Mokly reads version {supported}. |
| An index that is not valid     | Serve gave an index that this Mokly cannot read: {cause}.                      |

`{n}` is `none` when the index has no version, and `{supported}` is the index
version of the format inventory.

## Protocol

The server uses the
[MCP stdio transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports#stdio).
Each message is one JSON-RPC 2.0 message on one line of UTF-8 that ends with
LF. Standard output carries only answers. Standard error carries the warning
lines of the server, each `! {message}`, such as the warning of a
[browser without the sandbox](./mokly-mcp-pictures.md#browser). The server
also writes each warning of Mokly's own libraries as such a line. It redacts
each line and escapes its control characters, as `connect` does.

The server knows the protocol versions `2024-11-05`, `2025-03-26`,
`2025-06-18` and `2025-11-25`. The `initialize` answer repeats the version of
the client when the server knows it. Otherwise, the answer gives
`2025-11-25`. The server offers the tools capability only. Its name is
`mokly`, and its version is the version of the CLI.

The `initialize` answer has instructions for the agent. They tell the agent to
call `build_errors` and to check each screen edit with the tools before it
ends a turn.

`ping` answers at any time. Tool requests work after the server answers
`initialize`, also before `notifications/initialized`. Decision: tool requests
work before that notification. A refusal was rejected, because it fails a
client for no gain.

Calls run at the same time. The answers come in the order in which the calls
end. `notifications/cancelled` stops its call, and that call gets no answer.

A tool error is a tool result with `isError`. Invalid arguments also give a
tool error, so the agent can correct its call. Each tool refuses an argument
name that it does not know, and arguments that are not a JSON object, such as
an array.

When standard input ends, the server stops each running call and its browser.
The server then exits with status 0. On SIGTERM, SIGINT or SIGHUP, the server
ends as at the end of standard input. When standard input fails, the server
exits with status 1, as when standard output fails.

The server answers these protocol errors:

| Code   | Message                            | Case                                                    |
| ------ | ---------------------------------- | ------------------------------------------------------- |
| -32700 | Invalid JSON.                      | A line is not JSON.                                     |
| -32600 | Invalid JSON-RPC request.          | A line is JSON but not a JSON-RPC 2.0 message.          |
| -32600 | Request too large.                 | A line is longer than 1 MiB. The server reads on.       |
| -32600 | Initialize the server first.       | `tools/list` or `tools/call` comes before `initialize`. |
| -32600 | The server is already initialized. | A second `initialize` comes.                            |
| -32600 | Request ID is already in use.      | A request uses the ID of a request that still runs.     |
| -32601 | Method not found.                  | The server does not know the method.                    |
| -32602 | Invalid request parameters.        | The parameters of a method are not valid.               |
| -32602 | Unknown tool: {name}.              | A tool call names a tool that the server does not have. |

## Entry List

The `list_entries` tool takes an optional `query`. It gives one JSON object
with `revision`, `changesStatus` and `entries`.

`entries` holds each current entry, its variants included, sorted by path. It
holds no removed entry. Each entry has these fields:

- `path`, `kind`, `title` and `sourcePath`.
- `variantOf`, on a variant only.
- `change`, which is `added`, `changed` or `unmodified`, only while Changes is
  ready.
- `viewports` and `colorSchemes`, on a screen.
- `colorSchemes`, on a component and on a document.
- `steps`, the paths of the step screens, on a use case.

`query` keeps the entries whose path or title holds it, in any letter case.

The JSON text of one answer holds at most 50,000 characters. When the entries
do not fit, the answer keeps the first entries in path order that fit. It then
adds `omitted`, the number of the other entries, and `hint`, the text "Give
query to narrow the list, such as a folder of the paths." An answer that fits
has neither field. Decision: a bound, because a client refuses or saves aside
a large tool result, as Claude Code does past its limit.

When the newest rebuild of serve failed or has not finished, the answer ends
with one more text, the [rebuild line](#rebuild-line).

## Pictures

The `render_entry` tool makes a PNG picture of one view of the catalogue.
[Mokly MCP Pictures](./mokly-mcp-pictures.md) gives its rules.

## Build Errors

The `build_errors` tool takes no arguments. It reads the
[build state](./mokly-serve-build-state.md) of serve with the read rules of
the index, about four times each second, until serve settles: no rebuild
waits or runs, and no view waits for its first render. It answers when serve
stays settled for one second: a read that starts at least one second after
the first settled answer, with the same newest rebuild, finds serve still
settled. The wait ends after 60 seconds, also while a read still runs. A
reply that the tool received before then still counts, so the answer can come
a moment later, while the tool decodes that reply and writes its answer.
While serve answers 503, it is not ready, and the tool reads on.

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

Decision: one quiet second, because serve counts a change only after its
watcher reports the change, so a read right after an edit can show the state
before the edit. The second counts to the start of a read, because serve takes
its state when it handles the read, and a slow answer can carry an older
state. Decision: a bound for each diagnostic, so that one long error leaves
room for the others. Decision: 60 seconds, so that a turn does not wait without
end for a large catalogue. A reply that came before the limit counts, because
it holds a state that serve took before the limit. Decision: a hint that names
the strict build when the answer holds no error, because a later error never
passes an earlier one. Decision 2200 F chose a tool that waits until
serve settles. A tool that reads once was rejected, because it can report a
success for an edit that serve has not taken.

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
the Serve build state version of the format inventory. Decision: a 404 is an
error that names the shipped check, never an answer with no errors, because
the serve of a checkout can be a Mokly release without the route.

### Rebuild Line

`list_entries` and `render_entry` read the build state once, with no wait,
after their own reads. Their answer ends with one more text when the newest
rebuild has one of these states:

- `failed`: "Serve's newest rebuild {n} failed, so this shows the last good
  catalogue. Call build_errors for each error. The first error: {error}"
  `{error}` is the first line of the first diagnostic of the failed rebuild,
  cut as a diagnostic of [Build Errors](#build-errors) is cut. The text ends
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
