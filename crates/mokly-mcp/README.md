# mokly-mcp

`mokly-mcp` is the Mokly MCP server. An agent uses its tools to check its
work against a running `mokly serve`: `list_entries` lists the entries of the
catalogue, and `render_entry` makes a PNG picture of one view. The hidden
`mokly mcp` command of `mokly-cli` composes the crate with the system services
and serves standard input and output. `mokly connect` registers that command
for each agent process. Depend on the crate only to run or to test the server.

The crate builds on Linux and macOS. On Windows it is empty, and `mokly mcp` is
not a command.

## Responsibilities

- Speak MCP over stdio: one JSON-RPC 2.0 message on each LF-ended line, with
  the protocol errors, the lifecycle, and the cancellation of a call.
- Run the tool calls at the same time, and stop each running call when
  standard input ends.
- Read the catalogue index and the documents of serve at the origin of
  `MOKLY_SERVE_ORIGIN`, and keep no catalogue state.
- Choose the view of an entry, and make its picture with headless Chromium
  over a DevTools pipe.
- Give each failure as a tool error with a fixed text.

## What This Crate Does

`StdioServer` reads one line at a time, with a limit of 1 MiB for each line,
and writes only answers. `tools/list` and `tools/call` work after the
`initialize` answer. Each tool call runs as its own task, so the answers come
in the order in which the calls end. `notifications/cancelled` aborts its
call, which then gets no answer. When standard input ends, the server aborts
each running call, waits for each one to stop, and returns.

`McpTools` reads the index at each call through `ServeReader`. `HttpServe`
reads with one `reqwest` client that follows no redirect and uses no proxy,
with a limit of 30 seconds for the index and 180 seconds for a document. The
index must have the index version of this build. Unknown fields are ignored,
because the serve of a checkout can be another Mokly release. `list_entries`
gives one compact JSON object with the current entries sorted by path.
`render_entry` chooses the first view of the entry that matches the given
viewport and scheme, reads its document from serve, and then asks
`BrowserCapture` for the picture. At most two pictures run at a time, and a
picture has a limit of 120 seconds. A call without a valid
`MOKLY_SERVE_ORIGIN` gives the origin error, and the server still starts.

`ChromiumCapture` finds the browser at each picture through `BrowserLookup`:
`MOKLY_BROWSER`, then each Chromium name in the absolute entries of `PATH`,
name by name, then the app bundles on macOS. It starts the browser with a
private profile folder, in its own process group, with the DevTools pipe on
descriptors 3 and 4 through `mokly_platform::descriptors::pass_descriptors`.
Page scripts are off, the device scale factor is 1, and the browser emulates
the colour scheme of the view. A screen, a page and a document take the frame
of their viewport, or the content height with `fullPage`. A component takes
its content box. The browser ends on every path: the server kills its process
group, waits for its root, and then deletes the profile folder. A drop of the
picture future does the same, so a cancelled or timed-out picture also ends
its browser.

## Quick Start

```rust
use std::sync::Arc;

use mokly_mcp::browser::{BrowserLookup, ChromiumCapture, SystemExecutables};
use mokly_mcp::serve::{HttpServe, ServeOrigin};
use mokly_mcp::server::{McpServer, StdioServer};
use mokly_mcp::tools::McpTools;
use mokly_platform::processes::SystemProcessGroups;
use tokio::io::{BufReader, stdin, stdout};

async fn serve_stdio() -> Result<(), Box<dyn std::error::Error>> {
    let origin = ServeOrigin::from_setting(std::env::var_os("MOKLY_SERVE_ORIGIN").as_deref());
    let lookup = BrowserLookup::new(
        std::env::var_os("MOKLY_BROWSER"),
        std::env::var_os("PATH"),
        &[],
        Arc::new(SystemExecutables),
    );
    let capture = ChromiumCapture::new(lookup, Arc::new(SystemProcessGroups));
    let tools = McpTools::new(origin, Arc::new(HttpServe::new()?), Arc::new(capture));
    let server = StdioServer::new(Arc::new(tools), "0.0.0");
    server.serve(&mut BufReader::new(stdin()), &mut stdout()).await?;
    Ok(())
}
```

Run the command against a running serve:

```bash
MOKLY_SERVE_ORIGIN=http://127.0.0.1:4173 npx mokly mcp
```

## Development

```bash
cargo nextest run -p mokly-mcp
cargo clippy -p mokly-mcp --all-targets -- -D warnings
npm run test:browser -- tests/browser/mokly_mcp.spec.ts
```

The unit tests use unimock doubles and in-memory streams, with no disk,
network, process, or real clock. The server tests drive `StdioServer` over
`tokio::io::duplex`. The DevTools tests answer from a scripted browser on an
in-memory pipe. The tool tests read the small index under
`src/tools/_tests_/fixtures/`. The limit of 120 seconds runs on the paused
clock of Tokio. The browser spec starts `mokly mcp` against the example
catalogue with Playwright's Chromium and reads the size of each PNG. Use the
`mock` feature to mock the traits of the crate in the tests of another crate.

### Key Code

- [`src/server/session.rs`](./src/server/session.rs) defines `McpServer` and
  `StdioServer`, the loop of lines and calls.
  [`protocol.rs`](./src/server/protocol.rs) reads one line as a message, and
  [`answers.rs`](./src/server/answers.rs) holds the answers and the protocol
  errors. [`lines.rs`](./src/server/lines.rs) reads the lines with their limit.
- [`src/tools/set.rs`](./src/tools/set.rs) defines `Tools` and `McpTools`.
  [`entries.rs`](./src/tools/entries.rs) is `list_entries`,
  [`render.rs`](./src/tools/render.rs) is `render_entry` with the picture
  limits, and [`view.rs`](./src/tools/view.rs) chooses the view.
  [`schema.rs`](./src/tools/schema.rs) describes the tools for `tools/list`,
  and [`errors.rs`](./src/tools/errors.rs) gives the text of each tool error.
- [`src/serve/`](./src/serve/) holds `ServeOrigin`, the rules of
  `MOKLY_SERVE_ORIGIN`, `ServeReader` with `HttpServe`, and the tolerant index
  decoder.
- [`src/browser/capture.rs`](./src/browser/capture.rs) defines
  `BrowserCapture` and `ChromiumCapture`. [`lookup.rs`](./src/browser/lookup.rs)
  finds the browser through `Executables`.
  [`launch.rs`](./src/browser/launch.rs) starts it and owns its process group
  and profile folder. [`cdp.rs`](./src/browser/cdp.rs) is the DevTools
  connection, [`frames.rs`](./src/browser/frames.rs) reads its NUL-ended
  messages, and [`picture.rs`](./src/browser/picture.rs) holds the steps of a
  picture and the content box script.

### Related Docs

- [Mokly MCP server](../../docs/protocol/mokly-mcp.md)
- [Mokly Connect agents](../../docs/protocol/mokly-connect-agents.md)
- [Frame content box](../../docs/protocol/mokly-frame-content-box.md)
