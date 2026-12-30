# mokly-mcp

Status: The server still refuses a detail file whose prop schema holds an unknown keyword. The prop schema item (`plans/follow-ups/mcp-index-read-refuses-prop-schema-keyword.md`) fixes it.

`mokly-mcp` is the Mokly MCP server. An agent uses its tools to check its
work against a running `mokly serve`. `list_entries` lists the entries of the
catalogue. `entry_details` gives one entry with its components and the used
instances of each view. `render_entry` makes a PNG picture of one view.
`describe_element` finds one described element in a view and describes it.
`build_errors` waits for serve to settle and reports build errors. The hidden
`mokly mcp` command of `mokly-cli` composes the crate with the system services
and serves standard input and output. `mokly connect` registers that command
for each agent process. Depend on the crate only to run or to test the server.

The crate builds on Linux and macOS. On Windows it is empty, and `mokly mcp` is
not a command.

## Responsibilities

- Speak MCP over stdio: one JSON-RPC 2.0 message on each LF-ended line, with
  the protocol errors, the lifecycle, and the cancellation of a call.
- Run the tool calls at the same time, and stop each running call when
  standard input ends or the caller stops the server.
- Read the catalogue index, build state, entry details and documents of serve
  at the origin of `MOKLY_SERVE_ORIGIN`, and keep no catalogue state.
- Choose the view of an entry, and make its picture with headless Chromium
  over a DevTools pipe, in the sandbox of Chromium wherever that sandbox
  starts, and with only the variables of the environment that the browser
  needs. A browser without the sandbox reaches only serve, and the line of
  its picture says so.
- Give each failure as a tool error with a fixed text.

## What This Crate Does

`StdioServer` reads one line at a time, with a limit of 1 MiB for each line,
and writes only answers. `tools/list` and `tools/call` work after the
`initialize` answer. Each tool call runs as its own task, so the answers come
in the order in which the calls end. `notifications/cancelled` aborts its
call, which then gets no answer. A call that panics gets the protocol error
-32603. The warning of the server names its task only, because the panic hook
of the process writes the panic text. One loop waits for the next line, an ended call, the stop future that
the caller gives, and the writer of the answers. The writer takes the answers
from a queue in memory without a limit, so a client that does not read an
answer delays none of the others. The queue grows while a client sends requests
and reads no answer. When standard input ends, the server aborts each running
call and waits for each one to stop. It then writes the answers that are
ready, and returns. It does the same when the stop future completes, such as
at a signal, but then it waits at most one second for a client that does not
read, also when the stop comes after the end of the input.

Tool arguments must be a JSON object. An omitted `arguments` gives an empty
object. Unknown fields and other JSON types give a tool error.

`McpTools` reads serve at each call through `ServeReader`. `HttpServe` uses
one `reqwest` client that follows no redirect and uses no proxy. It has a
30-second limit for the index and build state, and 180 seconds for a
document. The index and build state must have the versions of this build.
The readers ignore unknown fields, because serve can be another Mokly
release. `list_entries` gives one compact JSON object with the current
entries sorted by path. A
screen gives its viewports and colour schemes, and a component its colour
schemes only. While Changes is ready, an entry gives its `change`: `added`,
`changed` or `unmodified`. A current entry with the change `removed`, which
only an index that breaks its contract holds, gives no `change`. The JSON
text holds at most 50,000 characters. When the entries do not fit, it keeps
the first entries that fit, whole, and adds `omitted`, the number of the
others, and a `hint` to give `query`.

`entry_details` reads the index and then the detail file of the entry's
family through `ServeReader::detail`, with the lenient reader of
`mokly-model`. It gives the fields of the entry, its description, its props,
its steps, the registered components of its views, and the instances of each
view with their keys, as
[Entry Details](../../docs/protocol/mokly-mcp-entries.md#entry-details) says.
A view without usage gives `pending` or `unavailable`. When the answer passes
50,000 characters, it keeps as many instances as fit and adds `omitted` and a
`hint`.

`describe_element` takes an `ElementRef` of the viewer. It chooses the view of
the description, or of the step of a use case, through the checks of
`render_entry`, and reads the usage of that view from the detail file. It then
asks `BrowserCapture::describe` to load the document as for a picture and to
run the script of
[`element_script.rs`](./src/browser/element_script.rs) in the page. That
script lists the layers under `body` with the region of their innermost
marker pair, and follows the viewer's
[matching rules](../../docs/protocol/mokly-element-references.md#matching):
the path from the owner's top elements first, and else the best scored
element of the owner. The answer gives the match, the text and the outer HTML
with their character bounds, the border box, 20 computed styles, and the
instance region that holds the element with its component and props.

`render_entry` chooses the view, reads its document from serve, and then asks
`BrowserCapture` for the picture. A screen takes the first view of the index
that matches the given viewport and scheme. A component always takes its
first desktop view that matches the scheme, light first, as its frame in the
viewer does, so `viewport` has no effect on it. A page or a document lays out
at the frame of the given viewport, or at the reading frame of the viewer,
760 × 800, without one. At most two pictures run at a time, and a picture has
a limit of 120 seconds. After each picture, the tool reads the index again,
and it takes the picture again within the same limit when serve has other
render inputs, as [the picture rules](../../docs/protocol/mokly-mcp-pictures.md#the-picture)
say. The limit covers each retry as a whole, its wait for a picture slot
included, but not the index read after a picture, which keeps its limit of 30
seconds. A call without a valid `MOKLY_SERVE_ORIGIN` gives the origin error, and
the server still starts.

`build_errors` reads the build state about four times each second. A read
confirms that serve is settled if it finds the same newest rebuild settled
and starts at least one second after the first settled reply arrived.
The wait stops at 60 seconds, also during a read. A reply that arrived before
then still counts. The answer can come a moment later while the tool decodes
the reply and writes its answer.
If serve has yet to settle, the tool gives the last state with
`settled: false`, or the not-ready tool error if it read no state.

The JSON text holds at most 50,000 characters. It keeps whole rebuild
diagnostics, failed views and pending views, in that order, while they fit.
A diagnostic text holds at most 8,000 characters. A longer text keeps as
many of its first characters as fit with the mark that gives the omitted
character count. When an answer omits errors and keeps no rebuild diagnostic
or failed view, its hint names the strict build command. The other hints
tell the agent to fix the listed errors or wait for more views.

`list_entries` and `render_entry` read the build state once after their other
work. They append a rebuild line when the newest rebuild failed, waits, or
runs. For a failed rebuild, the line includes the first line of its first
diagnostic, if present, with the same character bound.

`ChromiumCapture` finds the browser at each picture through `BrowserLookup`:
`MOKLY_BROWSER`, then each Chromium name in the absolute entries of `PATH`,
name by name, then the app bundles on macOS. It starts the browser with a
private profile folder, in its own process group, with the DevTools pipe on
descriptors 3 and 4 through `mokly_platform::descriptors::pass_descriptors`.
`mokly_platform::private_directory::create_outside` makes the profile folder
outside `ServerProcess::checkout`. Chromium also writes temporary files of its
own, so the browser gets the `tmp` folder inside its profile folder as its
`TMPDIR`. When the path of Chromium's socket would be too long there, it gets
the folder that holds the profile folder instead. On macOS, it gets its `TMPDIR`
as `MAC_CHROMIUM_TMPDIR` too, which Chromium reads there.
The browser gets only these variables of `ServerProcess::environment`, each
when it is set: `HOME`, `PATH`, `TMPDIR`, `TZ`, `LANG`, `LANGUAGE`, the `LC_`,
`XDG_` and `FONTCONFIG_` variables, `DISPLAY`, `WAYLAND_DISPLAY`, and the
proxy variables in upper and lower case.

The browser starts in the sandbox of Chromium. It has answered when it
answers its first DevTools command, `Browser.getVersion`. When a browser in
the sandbox stops before it answers, a browser with `--no-sandbox` starts in
its place. When that browser answers, each later browser of the run also
starts without the sandbox, and the server writes one `tracing` warning, "The
picture browser runs without Chromium's sandbox: {cause}.", with the error
line of the first browser as its cause. When it stops too, the picture fails
with its error line, and the next picture tries the sandbox again. When
`ServerProcess::root` is set, each browser starts with `--no-sandbox` at once,
because Chromium refuses its sandbox as root, and the cause of the one
warning is "the server runs as root". The error line of a browser is the last
line of its error output that holds `:FATAL:`, or else its last line that
holds text and does not end a stack trace. The server keeps the last 16 KiB of
that output.

A browser without the sandbox reaches only the origin of serve, so its
renderers parse no image, font, style sheet or frame of another site. It gets
`--proxy-server=http://127.0.0.1:0`: no socket can listen on port 0, so each
connection to that proxy fails at once on every host, and no other process can
answer it. It also gets `--proxy-bypass-list=<-loopback>;{scheme}://{host}:{port}`, with the
origin of the document of its picture and the port always written.
`<-loopback>` ends the bypass of loopback hosts that Chromium has by default,
so another port or another name of the same machine also goes to the dead
proxy. Its picture has `Picture::serve_only`, and `render_entry` then ends the
line with " · without content from other sites", after " · cut at 4,000
pixels" when both apply.

Scripts are off in the document and in each of its frames: the browser switch
`--blink-settings=…,scriptEnabled=false` turns them off in each renderer
process from its start, and `Emulation.setScriptExecutionDisabled` stays on
the page as a second guard. The device scale factor is 1, and the browser
emulates the colour scheme of the view. After the load and the fonts, the
server reads the HTTP status of the document from its navigation entry,
because Chromium shows the error body of serve as a page. A status other than
200 ends the picture, and a browser without the status, before Chromium 109,
goes on. A screen, a page and a document take their frame, or the content
height with `fullPage`. A component first lays out at the desktop frame, where
the server measures its content box. It then lays out again at its own frame,
as the viewer sizes the frame of a component: on each axis twice the offset of
the box plus its size, rounded up, each side from 1 to 4,000 pixels. The
server waits again for the fonts and for each image, and takes that frame from
the corner of the document. Without a content box, the picture is the desktop
frame. The browser ends on every path: the server kills its process group,
waits for its root, and then deletes the profile folder. A drop of the picture
future does the same, so a cancelled or timed-out picture also ends its
browser. `PictureSlots` holds the limit of two pictures. Each browser keeps the
`PictureSlot` of its call until that work is done, also after a drop of the
future.

## Quick Start

```rust
use std::future::pending;
use std::sync::Arc;

use mokly_mcp::BoxFuture;
use mokly_mcp::browser::{BrowserLookup, ChromiumCapture, ServerProcess, SystemExecutables};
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
    // Each browser gets only the variables that it needs. Set `root` when the
    // effective user is root, such as from `rustix::process::geteuid()`. Set
    // `checkout` to the root of the checkout that the server works in.
    let server = ServerProcess {
        environment: std::env::vars_os().collect(),
        root: false,
        checkout: None,
    };
    let capture = ChromiumCapture::new(lookup, Arc::new(SystemProcessGroups), server);
    let tools = McpTools::new(origin, Arc::new(HttpServe::new()?), Arc::new(capture));
    let server = StdioServer::new(Arc::new(tools), "0.0.0");
    // Serve until standard input ends. A future that a signal completes
    // stops the server in the same way.
    let stop: BoxFuture<'static, ()> = Box::pin(pending());
    server.serve(&mut BufReader::new(stdin()), &mut stdout(), stop).await?;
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
npm run test:browser -- tests/browser/mokly_mcp.spec.ts tests/browser/mokly_mcp_elements.spec.ts
```

The unit tests use unimock doubles and in-memory streams, with no disk,
network, process, or real clock. The server tests drive `StdioServer` over
`tokio::io::duplex`, and an ordered log shows that the end of the input and a
stop each end every running call before the server returns. The DevTools tests
answer from a scripted browser on an in-memory pipe. The tool tests read the
small index under `src/tools/_tests_/fixtures/`. Before a test serves it, the
strict index reader of `mokly-model` must accept it, so the tests read only
an index that serve can give. The bound of the entry list runs on an index of
1,000 pages that a test builds in memory. Tests hold build state replies on
Tokio's paused clock to check the quiet second and the 60-second limit. They
also check argument errors, diagnostic and JSON bounds, and the rebuild line.
The picture limit of 120 seconds also runs on the paused clock. The fence tests
under `src/tools/_tests_/render_fence/` change the index of serve while a
picture waits, and check which changes take the picture again, the status of
a load of the browser, and the end of the retries at the limit.

The `entry_details` and `describe_element` tests read the detail file under
`src/tools/_tests_/fixtures/`, which the lenient detail reader of
`mokly-model` accepts, and a double of `BrowserCapture::describe`. They check
the fields and the instances of each view, the file of a variant's family,
each failed read of the file, the bound of the answer, the holding instance
of a found element, an element outside every region, a missing element, a
missing step, and an unknown argument.

The integration tests under `tests/` run the real boundaries. `HttpServe`
reads local listeners. The build state read gives the body or HTTP status.
A redirect gives its status after one request. Each read limit ends the read
on Tokio's paused clock. `ChromiumCapture`
starts a fake browser, a shell script that records each start, its proxy
switches, its process, its profile folder, its environment and a child that
it starts. It has one ending for a start in the sandbox and one for a start
with `--no-sandbox`: it fails, waits, aborts with a FATAL line and a stack
trace as Chromium does, answers its first DevTools command, or answers each
command of a picture. A browser that stops early and a dropped picture each
leave no process and no profile folder. A checkout that holds each temporary
folder gets an error and no browser. Each browser gets only the variables
that it needs. A browser that aborts in the sandbox gets a start without it
for the rest of the run, with one warning that the `tracing` capture of
`mokly-test-support` reads. A browser that also aborts without the sandbox
gives its FATAL line, and the next picture tries the sandbox again. As root,
each start is without the sandbox. Each start without the sandbox gets the
dead proxy and the origin of its own document, and its picture says so. A
start in the sandbox gets neither. The browser spec starts `mokly mcp` with
Playwright's Chromium. It checks that `build_errors` reports a settled
example serve without failures. It reads the size of each PNG against the
example catalogue, compares the picture of a component with its frame in the viewer,
and checks against a small test server that no script of a document or of
its frames runs. When that server answers the load of the browser with 404,
the call gives the document error, not a picture. A wrapper script that
refuses each start without `--no-sandbox` makes the server fall back, and as
root the server starts it without the sandbox at once. The spec checks that
the frame from another site does not load, the line of the picture, and the
warning on standard error with the cause of its host. The element spec
`tests/browser/mokly_mcp_elements.spec.ts` reads the key of an instance with
`entry_details`, and checks with `describe_element` an exact match, a guess
after a changed path, no match, and an element outside every instance region
in a use case step. Use the `mock` feature
to mock the traits of the crate in the tests of another crate.

### Key Code

- [`src/server/session.rs`](./src/server/session.rs) defines `McpServer` and
  `StdioServer`, the loop of lines and calls.
  [`protocol.rs`](./src/server/protocol.rs) reads one line as a message, and
  [`answers.rs`](./src/server/answers.rs) holds the answers and the protocol
  errors. [`lines.rs`](./src/server/lines.rs) reads the lines with their limit.
- [`src/tools/set.rs`](./src/tools/set.rs) defines `Tools` and `McpTools`.
  [`entries.rs`](./src/tools/entries.rs) is `list_entries`, and
  [`entry_list.rs`](./src/tools/entry_list.rs) writes its JSON text within
  the bound of one answer. [`render.rs`](./src/tools/render.rs) is
  `render_entry` with the picture limits and the read of the index after each
  picture, and
  [`view.rs`](./src/tools/view.rs) chooses the view.
  [`entry_details.rs`](./src/tools/entry_details.rs) is `entry_details`, and
  [`component_lines.rs`](./src/tools/component_lines.rs) writes the
  components and instances of its answer.
  [`describe_element.rs`](./src/tools/describe_element.rs) is
  `describe_element`.
  [`build_errors.rs`](./src/tools/build_errors.rs) waits for serve to settle.
  [`build_error_answer.rs`](./src/tools/build_error_answer.rs) writes its
  bounded JSON text. The entry list and build errors use
  [`answer_size.rs`](./src/tools/answer_size.rs) for the character bound.
  [`rebuild_line.rs`](./src/tools/rebuild_line.rs) formats the rebuild line.
  Both answers use [`diagnostic_text.rs`](./src/tools/diagnostic_text.rs) to
  bound each diagnostic text.
  [`schema.rs`](./src/tools/schema.rs) describes the tools for `tools/list`,
  and [`errors.rs`](./src/tools/errors.rs) gives the text of each tool error.
- [`src/serve/`](./src/serve/) holds `ServeOrigin`, the rules of
  `MOKLY_SERVE_ORIGIN`, `ServeReader` with `HttpServe`, and the index, build
  state and entry detail decoders.
- [`src/browser/capture.rs`](./src/browser/capture.rs) defines
  `BrowserCapture`, `ChromiumCapture` and `ServerProcess`.
  [`lookup.rs`](./src/browser/lookup.rs) finds the browser through
  `Executables`. [`sandbox.rs`](./src/browser/sandbox.rs) starts each browser
  in the sandbox first, starts it again without the sandbox, and writes the
  one warning. [`launch.rs`](./src/browser/launch.rs) starts one browser with
  the variables of [`environment.rs`](./src/browser/environment.rs) and the
  arguments of [`switches.rs`](./src/browser/switches.rs), which hold the dead
  proxy of a browser without the sandbox, and owns its process group and
  profile folder. [`error_output.rs`](./src/browser/error_output.rs) keeps the
  end of its error output and finds its error line.
  [`cdp.rs`](./src/browser/cdp.rs) is the DevTools
  connection, [`frames.rs`](./src/browser/frames.rs) reads its NUL-ended
  messages, and [`picture.rs`](./src/browser/picture.rs) holds the steps of a
  picture, the content box script and the frame of a component.
  [`describe.rs`](./src/browser/describe.rs) holds the request and the answer
  of a description, and
  [`element_script.rs`](./src/browser/element_script.rs) the script that
  finds and describes the element.
- [`tests/boundaries/`](./tests/boundaries/) holds the integration tests, the
  local listeners and the fake browser.

### Related Docs

- [Mokly MCP server](../../docs/protocol/mokly-mcp.md)
- [Mokly MCP pictures](../../docs/protocol/mokly-mcp-pictures.md)
- [Mokly MCP entries](../../docs/protocol/mokly-mcp-entries.md)
- [Mokly Connect agents](../../docs/protocol/mokly-connect-agents.md)
- [Frame content box](../../docs/protocol/mokly-frame-content-box.md)
