# Mokly MCP Server

Status: The build errors tool of the server is not built yet. [Milestone 33 of the agents panel plan](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md#milestone-33-the-mokly-mcp-server) builds it.

`mokly mcp` runs the Mokly MCP server on standard input and output. An agent
uses it to check its work against a running serve. The server lists the
entries of the catalogue, makes a picture of one view, and reads the build
errors of serve (decision 176 A).
[`mokly connect`](./mokly-connect-agents.md#mokly-mcp-server) registers the
server for each agent process.

## Command

`mcp` is a hidden command of the MIT CLI. The top-level help and the CLI
guides do not list it. `mokly mcp --help` prints its own help. The command
takes no options of its own. Decision: a hidden command, because `connect`
starts it. A listed command was rejected, because it would change the help
that Mokly ships.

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

| Case                           | Text                                                                  |
| ------------------------------ | --------------------------------------------------------------------- |
| Serve does not answer          | Serve did not answer at {origin}: {cause}.                            |
| Serve answers a status not 200 | Serve answered {status} for its catalogue index.                      |
| Another index version          | Serve gives catalogue index version {n}; this Mokly reads version 10. |
| An index that is not valid     | Serve gave an index that this Mokly cannot read: {cause}.             |

`{n}` is `none` when the index has no version.

## Protocol

The server uses the
[MCP stdio transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports#stdio).
Each message is one JSON-RPC 2.0 message on one line of UTF-8 that ends with
LF. Standard output carries only answers.

The server knows the protocol versions `2024-11-05`, `2025-03-26`,
`2025-06-18` and `2025-11-25`. The `initialize` answer repeats the version of
the client when the server knows it. Otherwise, the answer gives
`2025-11-25`. The server offers the tools capability only. Its name is
`mokly`, and its version is the version of the CLI.

The `initialize` answer has instructions for the agent. They tell the agent to
check each screen edit with the tools before it ends a turn.

`ping` answers at any time. Tool requests work after the server answers
`initialize`, also before `notifications/initialized`. Decision: tool requests
work before that notification. A refusal was rejected, because it fails a
client for no gain.

Calls run at the same time. The answers come in the order in which the calls
end. `notifications/cancelled` stops its call, and that call gets no answer.

A tool error is a tool result with `isError`. Invalid arguments also give a
tool error, so the agent can correct its call. Each tool refuses an argument
name that it does not know.

When standard input ends, the server stops each running call and its browser.
The server then exits with status 0. When standard output fails, the server
exits with status 1.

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
- `viewports` and `colorSchemes`, on a screen and on a component.
- `colorSchemes`, on a document.
- `steps`, the paths of the step screens, on a use case.

`query` keeps the entries whose path or title holds it, in any letter case.

## Pictures

The `render_entry` tool takes `path`, and the optional `viewport`,
`colorScheme` and `fullPage`. `viewport` is `mobile` or `desktop`.
`colorScheme` is `light` or `dark`. `fullPage` is a boolean, and it has no
effect on a component.

The tool returns a PNG picture of one view as serve renders it now. One text
line follows the picture, such as
"example/screens/welcome · Desktop · Light · 1280 × 800 · revision 3". The line
ends with " · cut at 4,000 pixels" when the server cut a side of the picture
at 4,000 pixels.

### View Choice

For a screen or a component, the server takes the first view, in the order of
the index, that matches the given values. The index has mobile before desktop
and light before dark, as the viewer opens a screen. A page has one light
document. A document has the colour schemes of its catalogue.

### The Picture

The picture shows the document of the view as the frame of the viewer shows
it. Page scripts are off. The device scale factor is 1. The document has the
colour scheme of the view. The server makes the picture after the load and the
fonts.

A screen, a page and a document lay out at the
[canvas frame](./mokly-shell-device-chrome.md#canvas-frames) size of the
viewport. Desktop is 1280 × 800, and mobile is 390 × 844. When the call gives
no viewport, a page or a document lays out at the desktop size. With
`fullPage`, the picture takes the content height, from the frame height to
4,000 pixels.

A component lays out at the desktop size. Its picture is its
[content box](./mokly-frame-content-box.md), rounded outward to whole pixels.
Each side is from 1 to 4,000 pixels. When the box is empty, the picture is the
desktop frame.

Decision: the frame sizes of the viewer and its documents with scripts off,
so that the agent sees what a member sees. Decision: a browser makes the
pixels. The render sidecar was rejected, because it returns HTML only.

The server first reads the document from serve, with a limit of 180 seconds.
At most two pictures run at a time, and later calls wait. Decision: two
pictures, to bound the memory of the browsers in a sandbox.

| Case                                 | Text                                                                                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No current entry has the path        | The catalogue has no current entry at {path}. Call list_entries for the paths.                                                                                                  |
| The entry is a use case              | {path} is a use case, which has no document of its own. Render one of its step screens: {steps}.                                                                                |
| No view matches                      | {path} has no {viewport} {colorScheme} view. Its views: {views}.                                                                                                                |
| A page with the dark scheme          | {path} is a page, which has only a light document.                                                                                                                              |
| A document without the scheme        | {path} has no {colorScheme} document. Its schemes: {list}.                                                                                                                      |
| Serve answers 404 for the document   | Serve has no document for {path} now. The catalogue changed while the picture was made. Try again.                                                                              |
| Serve answers 500 for the document   | Serve could not render {path}. Serve shows the cause only on its terminal. To see it, run npx mokly build --strict --no-changes --out {folder}, with a folder that Git ignores. |
| Serve answers another status not 200 | Serve answered {status} for the document of {path}.                                                                                                                             |

`{viewport}` and `{colorScheme}` are `any` when the call does not give them.
`{folder}` stays in the text as written. The command is the check of the
[catalogue validation guide](../guides/cli/check.md). Decision: the text names
that check, because the agent cannot read the terminal of serve.

A picture shows the newest publication of serve. After an edit, serve
publishes again only when its rebuild ends, so a picture right after an edit
can show the catalogue before it.

## Browser

The server uses Chromium. It finds the browser at each call, in this order:

1. `MOKLY_BROWSER`, the absolute path of an executable.
2. The first of `chrome-headless-shell`, `chromium`, `chromium-browser`,
   `google-chrome-stable`, `google-chrome` and `chrome` in the absolute
   entries of `PATH`.
3. On macOS, the Google Chrome and the Chromium app bundles.

Decision: Mokly bundles no browser, because the Chromium of each platform is
about 150 MB, and the sandbox template installs one. A bundled browser was
rejected for that reason.

Each picture starts its own headless browser with a private profile folder.
The server deletes the folder after the picture. The server controls the
browser over a private pipe, not a network port. No other local process can
then control it. The browser ends when the server ends. When a picture ends,
fails or is cancelled, the server ends the browser and each process that the
browser started.

The browser runs without the sandbox of Chromium. Decision: no Chromium
sandbox, as Playwright's default, because serve already runs the code of the
checkout as the same user. That sandbox also fails as root and in many
containers.

A picture has a limit of 120 seconds.

| Case                                 | Text                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `MOKLY_BROWSER` is not valid         | MOKLY_BROWSER must be the absolute path of a Chromium executable.                                          |
| No browser is found                  | No Chromium browser was found. Install Chromium or Google Chrome, or set MOKLY_BROWSER to the path of one. |
| The picture passes its limit         | The browser did not finish the picture in 120 seconds.                                                     |
| The browser stops early              | The browser {program} stopped before it answered: {last error line}.                                       |
| The browser does not start           | The browser {program} could not start: {cause}.                                                            |
| The browser cannot load the document | The browser could not load {url}: {cause}.                                                                 |
| The browser cannot make the picture  | The browser could not make the picture: {message}.                                                         |

## Build Errors

The server reads the build errors of serve as decision 2200 answers.
