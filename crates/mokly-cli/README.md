# mokly-cli

`mokly-cli` provides the `mokly` binary and is the composition root of the
Mokly Rust core. It owns argument parsing and terminal presentation, and it
wires the other core crates into the `serve`, `build`, `publish`, `login`, and
`logout` commands.
It also holds the hidden `connect` command, which links a checkout to a host,
the hidden `mcp` command, which serves the Mokly MCP tools, and the hidden
`host` command, which hosts a checkout for a program on the same computer.
The `skills install` command copies the embedded Mokly skills into the skill
folders of Claude Code and Codex.
The npm shim in `@mokly/mokly` starts this binary with inherited streams. No
other crate depends on it.

## Responsibilities

- Parse public commands with clap.
- Use watched Serve when the command is omitted.
- Pass the `--host-origin` value of Serve to the server application and to
  each document backend.
- Select plain or rich output, or the JSON reporter of Serve, and protect
  terminal diagnostics.
- Stop Serve when the lifeline of its host program ends.
- Keep success and failure exit statuses at 0 and 1.
- Open the sign-in browser, accept a pasted code without echo, and show the
  local login status with secrets redacted.
- Load JSON configuration, validate the catalogue, and render every HTML or
  JavaScript view.
- Compute Changes from a pinned Git base and keep its validated result in memory.
- Compose the bounded view comparison reuse of Serve and admit only accepted
  classifications.
- Keep one captured base in Serve between classifications, and reuse it while
  its key and its freshness checks hold.
- In Serve, start the early renders of a fresh base and end them with their
  classification.
- Compose one rendering runtime, sidecar pool, bundle store, and render cache
  per command, and the render store in Serve.
- Link a checkout to a host with the hidden `connect` command, supervise its
  serve process, and run the embedded agent runner over the link.
- Serve the Mokly MCP tools of a running serve on standard input and output
  with the hidden `mcp` command.
- Host a checkout for a program on the same computer with the hidden `host`
  command: supervise its serve and write its state as JSON lines on standard
  output.

## What This Crate Does

The [CLI reference](../../docs/guides/cli/options-and-exit-status.md) lists
the commands, the options, the exit statuses, and the error categories. The
[help contract](../../docs/protocol/mokly-terminal-help.md) fixes the help and
version bytes. `--help` and `--version` write plain stdout in every output
mode.

`entry_login` connects the command to [mokly-login](../mokly-login/README.md).
`login_interaction` opens the platform browser and reports that sign-in is
waiting, even when the opener waits for the browser to close. On Unix, the
opener runs in its own process group. `login_interaction` reads silent
terminal input for the pasted-code path.
`login_output` writes the sign-in, status, and sign-out lines through the
same redactor that protects upload credentials.

`publish` checks the checkout before refreshing a stored login or looking up
the project. It uses `--token`, `MOKLY_TOKEN`, or the receiver's stored login
in that order. In CI, it uses the first two sources. A receiver origin uses
project lookup. An exact Plan URL, including a root URL with a query, skips
lookup. Mokly warns if you also pass `--project`. Stored-login publishing bypasses
proxies for loopback receivers. If the upload refuses a stored login and one
fresh Plan remains, publish refreshes the login and retries the built snapshot.

Build and publish show render and upload progress on the rich spinner. Plain
output writes phase starts, comparison steps, counts, and phase results to
stdout. The count can update every 10 seconds. Set
`MOKLY_PROGRESS=redraw` to replace the running line in plain output. In this
mode, counts can update every 3 seconds. The
[progress contract](../../docs/protocol/mokly-terminal-progress.md) defines the
line forms and intervals.

On Linux and macOS, every command first makes its standard input, output and
error blocking, before it reads or writes them and before any thread starts. A
closed stream gets no warning. Each other failure gives one plain warning line
on stderr, and the command goes on. The binary writes these lines after it
reads the command line, and help and version write none. On Windows, the
binary does not change these streams. The
[standard streams contract](../../docs/protocol/mokly-standard-streams.md)
gives the rule, the warning, and the shared mode of the open pipe.

The binary uses mimalloc as its global allocator. After Serve publishes its
first ready Changes, the binary sets mimalloc's default purge delay to 30 ms.
The purge delay is the time after which a freed memory range becomes due for its
return to the operating system. Before that point, and in `build` and
`publish`, the delay stays at mimalloc's own default of 1,000 ms. A valid
`MIMALLOC_PURGE_DELAY` value in the environment keeps priority over both values.

On Linux, the binary turns off transparent huge pages for its process when it
starts, for every command. So each memory range that mimalloc returns to the
operating system becomes free at once, and no partly freed 2 MiB huge page keeps
it allocated. A valid `MIMALLOC_ALLOW_THP` value in the environment also keeps
priority, so `1` or `2` keeps transparent huge pages on.

The children of the binary get the host setting as the
[rule of the Rust core architecture](../../docs/architecture/rust-core.md#crates)
says, and when `MIMALLOC_ALLOW_THP=0` or a parent process turned transparent
huge pages off first, every child keeps them off.

Build and Serve share the same runtime composition. Each command owns one
lazy sidecar pool. `--sidecars` and `MOKLY_SIDECARS` set an exact size.
The default uses the core count as its upper bound and applies the
[memory admission rules](../../docs/protocol/mokly-sidecar-memory.md#default-admission).
Each command also creates one render cache at its entry point and uses it
across catalogue preparation, document rendering, and live prop previews.
The timing layer of `--debug-timings` reads the same cache for its cache
counts. Head and base renders use `mokly_render::runtime::Runtime` with that
shared pool and cache. The render workers of a command are `CaptureWorkers`
over one `ThreadWorkers` pool. Their `PoolCaptureCapacity` limits each capture
window by the current admission bound of the sidecar pool, under the
[capture rules](../../docs/protocol/mokly-comparison-capture.md).
A `CommandProfile` selects the few policies that differ between the commands.
`build` and `publish` use `CommandProfile::OneShot`. Their pool recycles a
sidecar only when its resident memory passes the recycle bound, and each
sidecar uses a fixed V8 heap growth factor when its Node supports it. Their
runtime marks each `bundle` request with `end_service`.
Serve uses `CommandProfile::Serve`. Its
pool also recycles a sidecar after 500 renders, its sidecars keep V8's default
heap growth, its early renders run on the capture pool, and its `bundle`
requests never end the esbuild service. The
[sidecar memory contract](../../docs/protocol/mokly-sidecar-memory.md#sampling-and-recycling)
owns the recycle and heap growth rules, and the
[kept build context rules](../../docs/protocol/mokly-sidecar-kept-context.md)
own the end of the esbuild service.
The npm shim supplies its package root and Node
executable. Direct binary execution checks the adjacent installed package and
development ancestors for the sidecar entry. Node is the
`MOKLY_NODE_EXECUTABLE` value, or else `node`, and each sidecar start finds it
by the
[program lookup rule](../../docs/protocol/mokly-program-lookup.md). The
[sidecar start rules](../../docs/protocol/mokly-sidecar-pool.md#sidecar-pool)
say when a catalogue starts a sidecar. A catalogue that starts none needs no
package lookup result. A configured
renderer contributes its complete bundle source inventory even when the
catalogue has only HTML entries. The browser bundle comes from the matching
installed `@mokly/viewer` package. When the working configuration names a
renderer, PostCSS, or a local stylesheet under the Vite adapter, base
preparation leases an existing extraction of the base commit before it loads
the base configuration, and base reads use it. The
dependency step then reuses that lease, or it extracts the sources and
attaches the new lease before catalogue and graph preparation. Base preparation
passes the working repository root and the repository's cache namespace, the
`DiskCache` root, to `BaseSide`. Base render keys then name their paths without
the checkout folder. The
[terminal errors contract](../../docs/protocol/mokly-terminal-errors.md) owns
the scripts hint of base failures.

Each command also adds the bundle cache to its sidecar pool. `bundle_runtime`
composes `CachedBundles` over a `DiskCache` that the command's cancellation
stops. When `SystemLocations` gives no cache location, the pool gets a store
whose first call reports a store fault, and the store then stays off. The
store prints the entry warning and the directory warning of the
[cache warnings contract](../../docs/protocol/mokly-terminal-cache.md#cache-warnings)
through the command's diagnostics. The bundle cache and the base caches share
one announcement of the cache directory in each command. In `build` and
`publish`, they share one `OnceReporter`, which `render_runtime` returns for
the Changes of the command. Their terminal owner holds that line while the
head renders, under the
[cache directory rule](../../docs/protocol/mokly-terminal-cache.md#cache-directory).
In Serve, the `ServeDirectory` of the bundle cache
and the base cache notice of each comparison attempt share one flag.
`ServeDirectory` does not depend on a comparison attempt. Both write through
`Terminal::cache_notice`. `ServeProgress` holds one such notice while Serve
starts. `Progress::ready` writes the readiness layout and then releases it. A
startup that fails or is cancelled drops the notice, and a later notice prints
at once.
Serve prepares its head in the `full` mode of the
[capture modes](../../docs/protocol/mokly-sidecar-recipes.md#capture-modes)
until it publishes its first state. After successful readiness,
`ServeServices::head_published` switches each later head
preparation to `serveEdit`. Those preparations capture no reuse evidence and
offer nothing to the bundle cache. The base side of Serve, `build`, and
`publish` keep the `full` mode.

Serve also composes the
[render store](../../docs/protocol/mokly-render-store.md). `render_store_runtime`
builds one `DocumentWriter` over the `renders` kind at the same cache location,
with the `CAPACITY` bound, and `Runtime::with_document_store` gives it to the
head and base graphs. The writer reads the native build identity and indexes
the store while Serve starts. `serve_changes` calls `resume` after each
completed Changes result, so the store writes nothing before the first one.
`render_store_runtime::bind` gives the writer the Changes status of the current
publication as its `WriteReadiness`. The sidecar gate and pool, the rebuilds,
the head-return worker, and the server's work, captures, and Changes reference
probes each hold a lease of the writer's `WriteActivity` while they run. So the writer starts new work only
while Serve is idle. The writer prints the cache warnings through the command's
diagnostics, and its state reaches `--debug-timings` as `render.store` records.
`build` and `publish` compose no render store.

Serve validates an HTML, JavaScript, or mixed catalogue before it reserves a
loopback port, then serves it through `mokly-server` under the
[on-demand Serve contract](../../docs/protocol/mokly-on-demand.md). Watched
Serve attaches a `mokly-watch` observer before module evaluation. Before
adoption, it can prepare again under the
[watch readiness rule](../../docs/protocol/mokly-watch.md#watch-targets-and-readiness)
or when a [Vite rebuild rule](../../docs/protocol/mokly-vite-adapter-inputs.md#inputs-and-serve)
gains a formerly owned file. One
serialized queue handles watch events and the rich-mode `r` shortcut under the
[watch runtime contract](../../docs/protocol/mokly-watch-runtime.md). A valid
candidate replaces the public state and backend with the next revision. A
failed candidate keeps the last good state. After `Catalogue ready`, Serve
completes current usage and classifies Changes against one pinned merge base.
The usage pass starts its views in a sliding window of the worker count. Each
view first looks up its document on the shared render workers, and a cache or
store hit ends there without a batch or completion admission reading. A sidecar
call of its link checks still passes the gate checks below. A miss waits for a
batch place. The completion bound limits only the misses whose own root fragment
returned without failure. The batch and completion bounds read the current
sidecar capacity at each entry, and both use the smaller of that capacity and
the worker count. Both bounds also count the views of a replaced pass that
still render or complete. Both source roots share that capacity. A miss of a
JavaScript entry without saved slots waits for its own root fragment on its
resumed blocking thread. Any other miss keeps its worker permit until it ends
and takes no completion place. Every background view reads or builds its
document on the shared render workers, as HTTP renders, build, and comparison
do. So a view that waits for its own root fragment holds no render worker that
another view needs. A shared admission
gate lets foreground requests finish their sidecar calls before more base
requests start. The gate admits each call with a pool claim, which keeps the
call's place in the capacity until the call ends. Waiting calls of background
views go after the other waiting head calls, and they never wait for a whole
foreground request. After `Source::finished` reports a committed classification,
`BaseCompletion::base_finished` schedules one sidecar return pass. The
`mokly-head-return` worker runs one step of the pass at a time while the gate
is open and no base call waits at it. It holds the pool and the gate only
weakly, so an idle worker keeps neither alive. Each failed step reaches
stderr once through the sidecar `Diagnostics` reporter, and a failed exit wait
adds the warning that background preparation is disabled. The base preparation
bundles its stylesheet roots on its own thread, not on the shared render
workers. That thread is the classification thread, or the `mokly-base-prepare`
thread of an eager preparation. A base root that waits at the gate then never
holds a worker that a foreground render needs.
`Source::classification_runtime` also gives each classification `CaptureWorkers` with a separate capture pool. That pool
has as many threads as the smaller of the worker count and the admission limit
of the gate, and at least one. So the base capture and the early renders of a fresh base run on render
workers that foreground renders do not use. A base job that waits at the gate
then holds no shared worker, under the
[admission rules](../../docs/protocol/mokly-on-demand.md#background-work-and-replacement).
Ordinary reads, and every read through the kept base, still run on the shared
render workers.
Changes classification also prepares views on the shared render workers. Those
tasks read only retained base inputs and the head, so they schedule no base
source read and no base sidecar call. A view that needs the base source is
prepared later, in the ordered classification pass.
Serve composes one `comparison_reuse::MemoryComparisons` service for its
lifetime, with the fixed bound of the
[reuse rules](../../docs/protocol/mokly-comparison-reuse.md).
`Source::comparison_attempt` begins each classification's `ReuseAttempt` with
a `ReuseFence` over the adopted configuration, its roots, the digests of its
local Storybook configuration inputs, and the install-scripts mode. A view
whose kept proof still holds is not prepared.
`Source::finished` accepts the attempt after the Ready publication and
discards it after a failure. When an execution ends without `finished`,
`Source::discarded` discards the staging.
Serve captures one warning sink per preparation attempt and
reports each warning once under the
[build warnings contract](../../docs/protocol/mokly-build-warnings.md).
Shutdown follows the [runtime shutdown order](../../docs/protocol/mokly-runtime.md).

Serve keeps at most one captured base between classifications. The
[Serve base lifetime rule](../../docs/protocol/mokly-base-preparation.md#serve-base-lifetime)
owns what Serve keeps, the key, the freshness checks, the cancellation rule,
and the release events. `ServeChanges` owns the one slot, and every `Source`
of the process shares it. Each classification composes its own `ServeBase`
provider around `NativeBase`, and that provider holds only a weak handle of
the slot. A base reader keeps only its exact kept base, its cancellation, and
a `ReleaseBase` capability, which also holds only a weak handle of the slot.
It keeps no provider, so it holds no progress callback of the preparation and
no strong handle of the slot. An old reader can keep only its own base alive.
`ServeBase::find_kept` compares the `BaseKey`, then runs `Freshness::current`
outside the slot lock. A current base returns a reader with the
classification's own cancellation. Another key, a stale check, or a check
error other than a cancellation releases the kept base before the fresh
preparation. A cancelled classification keeps a valid kept base, and the
lookup returns `Error::Cancelled`. A release, which `ServeBase::release` also
makes through `ReleaseBase`, clears the slot only when the slot holds that
exact base, so a late reader cannot clear a newer base.

Only Serve gives `NativeBase` a `Freshness`. With it, `NativeBase` samples the
checkout identity before its first base read and records the evidence of the
preparation. `build` and `publish` take no sample and record no evidence. A
sample or record failure, other than a cancellation, gives no evidence, and
the fresh preparation continues without a kept base. The Git runner, the
source tree, the dependency step, the sidecar pool handle, and the render
workers of a fresh base follow one `PreparingBase` lifetime. Until the keep,
the classification, its capture scope, and the command stop can cancel it.
`ServeBase::keep` installs an eligible base in the slot inside the
classification's commit callback, and it detaches the lifetime there. After
that, only the command stop cancels the work of the kept base. A base that
Serve does not keep stays on the classification lifetime. In every command,
`NativeBase` builds the base runtime with `Runtime::for_base`, so the base
shares the style memo of the head runtime. When the base graph preparation
ends, `NativeBase` applies `BaseRenderAdmission` before it starts the
[early renders](../../docs/protocol/mokly-base-preparation.md#shared-render-runtime)
of the base through `RenderGeneration::prefetch_comparison`. It returns their
`PrefetchGuard` in `PreparedBase`. They never move to a kept base. The
classification holds the guard until the capture of that base returns, so
each exit stops the early renders and waits for them.

Serve also starts the
[eager base preparation](../../docs/protocol/mokly-eager-base-preparation.md)
of each head preparation attempt when its working configuration validates and
the configured sidecar size in `Common::sidecars` is at least three.
`serve_delivery::states` gives that size and the `NativeEagerFactory` to
`EagerStarts::configure`, and `EagerAttempts` keeps the factory only when the
size is at least three. Without that factory, `EagerAttempts::start` starts
nothing, no `Source` has pending work, and `Source::classify_native` prepares
the base serially after the usage pass.
`EagerAttempts` first cancels and joins the pending work of the earlier
attempt. One owned `mokly-base-prepare` thread runs the work under its own
`PreparingBase` lifetime, which the command stop also cancels. A failed or
replaced attempt, the usage pass or classification of its state, and Serve
shutdown end the work with `PendingChanges::cancel_and_join`. That call joins
the thread before it releases the sources and leases. The source phase pins
the base, samples the checkout, loads the base configuration, discovers the
base sources, and reads both clean dependency identities with the extraction
that a sidecar base needs. A base configuration that
[reads `main.*` before discovery](../../docs/protocol/mokly-storybook-main.md#reads-before-discovery)
discovers nothing in the source phase, because its `main.*` needs the
selected base dependencies. A complete extraction lease bypasses the cold
source wait. Otherwise discovery, the extraction, and the identity reads wait
through `SourceAdmission` until `ServeServices::head_published` reports the
first successful readiness. The attempts after that readiness do not wait. The
source phase stops after the pin when the key matches the kept base. The
adopted head, after any watch recheck, starts the validation phase. That
phase runs the dependency step, with
[any base install](../../docs/protocol/mokly-comparison-packages.md#javascript-package-selection),
then the graph-preparation admission. After that admission come the load of
the base `main.*` and the deferred discovery, and then graph validation. With
a kept base of another key, that phase also waits for the classification.
`ProvenValidation` is the graph-preparation admission of this work. When it
cannot prove the working installation, it holds the rest of the phase until
adoption. The work keeps its statuses, steps, cache notices, warnings, and the sidecar text of its base
source root in one `OrderedEvents` record. `Source::pending` hands the work to
the usage pass of its state. The classification adopts it through
`AdoptingBase` only when the key, the head dependency evidence, and the
working inputs are current. Adoption replays the record through the normal
reporting paths, selects the eager lifetime, and binds the classification's
capture workers before the early renders start. Otherwise the classification
prepares serially. A source that a reference refresh creates has no pending
work.

`build` pins the selected base after output admission and before catalogue
validation and rendering. Between the pin and catalogue validation, a configuration that
reads `main.*` before discovery loads it through
`Runtime::expand_storybook_roots`. `Transaction::protect_roots` then checks
the output boundary again against the roots from `main.*` and the authored
inputs. With Changes, the
[view pass](../../docs/protocol/mokly-build-pass.md) validates and writes both
sides in the protected private stage. A head-only build captures the head
once during the build check under its 256 MiB bound.
Viewer modules are validated before consumer rendering. Invalid package
scripts retain their path and parser position in a viewer-package failure.
`mokly-static` writes the output through its exclusive output transaction. The
[static build contract](../../docs/protocol/mokly-export.md) owns the output,
the Changes outcomes, and recovery. For both `build` and `publish`, build
preparation checks the validation, render, and Changes warnings for
`--strict`, and the static build checks the assembly warnings, such as
`detail-size`, before installation.

`publish` validates credentials and the committed clean checkout before it
calls the CLI-owned `StaticOutput` adapter. The adapter runs the same build
and output transaction as `build` in a private directory
outside the repository and returns the installed bytes with their typed
ownership and upload metadata to one cached upload preparation.
`mokly-publish` owns the exchange. The
[upload contract](../../docs/protocol/mokly-upload.md) owns the checkout
checks, the private directory, and its cleanup.

Build and publish install signal handling before command work. Cancellation
reaches Git, cache waits, installation, source reads, graph planning,
comparison, and document workers, even with no sidecar. A later signal kills
owned sidecars and exits immediately after any active output installation,
restoration, or cleanup settles. Serve uses its own idempotent stop state, and
a normal interruption exits 0. The
[terminal errors contract](../../docs/protocol/mokly-terminal-errors.md) owns
the interrupt outcomes.

One injected terminal writer handles startup, shortcuts, rebuilds, and render
diagnostics. Raw mode preserves carriage returns and ignores shortcut release
events. Catalogue counts include variants. While Changes runs, the comparing
spinner names the current comparison step in Serve, `build`, and `publish`.
The reporter implements output-mode precedence, fixed error
categories, recovery hints, control escaping, token redaction, ASCII fallback,
and display width bounds under the
[terminal output contract](../../docs/protocol/mokly-terminal-output.md).
`--debug-timings` emits the structured spans of the
[timings contract](../../docs/protocol/mokly-timings.md) without source text,
props, or error payloads. `MOKLY_DIAGNOSTIC=1` adds the redacted cause chain
and any supplied sidecar JavaScript stack.

The binary selects plain mode, rich mode, or the
[JSON reporter](../../docs/protocol/mokly-serve-host.md#json-reporter) of
Serve. `MOKLY_OUTPUT=json` selects the JSON reporter only when the command is
Serve, so the binary selects the reporter after parsing. The JSON reporter
formats text as plain mode does. `ServeTerminal` writes the JSON state lines
to stdout and sends the plain text of Serve to stderr. The binary creates
`ServeTerminal` after option validation. So a `cli-invalid` failure writes no
state line, also when an environment value such as `MOKLY_SIDECARS` causes it.

A host program can give Serve a
[lifeline](../../docs/protocol/mokly-serve-lifeline.md). On the Serve
path, after option validation, the binary reads `MOKLY_LIFELINE` and removes
it from its own environment, so no child process of Serve inherits it. It
removes the value while only the main thread runs. With the value
`stdin` and a pipe or a socket as stdin, Serve stops when a read of stdin
returns end-of-file or fails, as on a stop signal. Stdin is in blocking mode
from the start, so an empty pipe is not end-of-file. An unset or empty value
gives no lifeline. Each other request writes one warning to stderr through
`ServeTerminal` before Serve starts, and Serve runs without a lifeline. The
warning has the Serve warning form: `[mokly/warning] {message}` in plain mode
and in the JSON reporter mode, and a bounded `  ! {message}` line in rich
mode.

`--host-origin` lets one host page on another origin use Serve, under the
[serve host contract](../../docs/protocol/mokly-serve-host.md). The grammar
parses the value with the host origin rule of `mokly-model`, which keeps the
serialized origin of the value, such as `https://app.example` for
`HTTPS://App.Example:443`. It then builds the `HostHeaders` of
`mokly-server` from that origin. An invalid value fails with `cli-invalid`
before Serve starts. Each error of the rule has its own detail:

- A value that is not a valid host origin gets
  `host origin must have the form scheme://host[:port] and must not be a file: origin`.
- A value whose host is `*` or holds `*` gets
  `host origin must not have * in its host`.
- A value whose host holds `;` or `,` gets
  `host origin must not have ; or , in its host`.

Serve gives the same `HostHeaders` to its `Application` and to the
`GraphDocuments` of each catalogue state, also after a watched rebuild.
`mokly-server` then adds the response headers, admits the render calls of the
host origin, and adds the frame probe. A document that cannot take the probe,
such as one with a reserved frame probe attribute, is a failed render. Its
error reaches the terminal as `build-invalid`, with the detail of the static
build, when the background pass or a request reaches the view.

Serve answers its [build state](../../docs/protocol/mokly-serve-build-state.md)
at `/mokly-viewer/build.json`. `serve_rebuild::queue` makes one
`MemoryRebuilds` of `mokly-server`, the request channel of the rebuild loop,
and `RebuildRequests`, the only sender of rebuild requests.
`serve_delivery::create` gives the record to the `Application`, and
`ManualRebuilds` writes it. The `r` shortcut and a render that found a changed
source send each request through `RebuildRequests::request`, which counts the
request in the record before it queues the request. A request with no rebuild
that waits or runs starts a waiting rebuild, and a request during a rebuild
marks the running rebuild. The rebuild loop records a rebuild as waiting when
its batch gets an action, as running when it starts, and as finished after it
drains the watch changes and the rebuild requests that arrived meanwhile. A
rebuild that ends with queued work, or with a mark, hands over to the next
rebuild in one record. `ServeLines` words each failure for the record with the same functions
that print it: the plain errors of a failed rebuild through
`RebuildReporter::catalogue_diagnostics` and `server_diagnostics`, and the
plain errors of a failed render through the `FailureText` of `mokly-server`,
which `NativeServeState` gives to each `GraphDocuments`. Each wording uses the
error blocks of `error_blocks.rs` in plain mode, whatever the reporter mode,
and the redactor of the terminal.

The hidden `connect` command links a checkout to a host. The top-level help
and the CLI guides do not list it. `mokly connect --help` prints its own help,
and a snapshot test checks it. The
[connect contract](../../docs/protocol/mokly-connect.md) and the
[connect link](../../docs/protocol/mokly-connect-link.md) give its
requirements. The `connect` module and its own dependencies, such as
`mokly-link` and the agent-runner crates, build only on Unix. On another
platform, and on a Unix other than Linux and macOS, `mokly connect` fails at
once with `connect-unsupported-platform`. The `mokly-link` crate holds the
wire types, the socket, and the HTTP/2 roles. The command owns the exchange
request, the reconnect loop and its delays, the serve and runner supervision,
the screen forwarding to serve, the fixed loopback origin, the branch watcher,
the machine ID file, and the output lines.

Serve runs as a child process in its own process tree. Its stderr reaches the
terminal only through the redactor. The command starts serve with `--config`,
`--port 0`, `--host-origin` with the serialized `hostOrigin` of the exchange,
and `MOKLY_OUTPUT=json`. That value replaces any `MOKLY_OUTPUT` that the command
inherits. So serve uses its JSON reporter and writes its plain text to stderr.
Each serve also gets `MOKLY_LIFELINE=stdin` and a read end of one lifeline
pipe as its stdin. The command opens that pipe at the first start of serve and
keeps both ends until it ends. So serve and its sidecars end when the command
ends in any way, also after `SIGKILL`. The npm shim of a checkout CLI passes
its stdin to the native binary unchanged. When the command cannot open or
share the pipe, that start fails with the `Serve could not start` warning, and
the next start tries again. The command runs the serve of the checkout's CLI
only when the `serve --help`
of that CLI lists `--host-origin`. A checkout CLI from before that option does
not list it, so the command then runs serve from its own binary. `JsonReport`
reads the stdout of serve, and it keeps at most 1,024 bytes of a line in
memory. It takes the loopback address from the `listening` line. After the
`ready` line, the command reports serve as ready and forwards requests to that
address. The reader ignores every other line. It drops each line over the
[line limit](../../docs/protocol/mokly-serve-host.md#json-reporter) of 1,024
bytes, LF included. For each dropped line, it writes the warning
`A serve report line was too long to read.` through the `Reporter` of the
command.

The binary embeds the agent runner. On Unix, `mokly-cli` depends on the
agent-runner crates `runner-cli`, `runner-core`, `runner-agents`, and
`runner-transport` at one pinned Git commit. The command runs the runner over
the runner channel of the link.

When the runner stops early, the command prints a warning and kills each agent
process of the stopped runner start that still runs. After each of these
processes has exited, it waits from 1 to 30 seconds and starts the runner
again. Each runner start registers its agent processes in the current
`runner_cli::AgentProcesses` handle, and each restart replaces that handle
after the kill. On every path, before the command returns,
`AgentProcesses::force_stop` kills each agent process that is left and waits
for each exit, with no time limit. The command keeps each child process of the
runner waitable, as the
[host rule](https://github.com/Firna-AI/agent-runner/blob/c853e2ff31a5f3b3f6eef832f907520a4fa49809/docs/turns-and-agents.md#agent-programs-and-processes)
of the runner says.

The runner starts helper processes of the same binary with the hidden arguments
`connect --runner-helper mcp` and `connect --runner-helper git-credential`.
The `gh` wrapper of a run starts the hidden `connect --runner-helper gh`,
followed by the path of the real `gh` and the arguments of the call.
The binary checks for these arguments before any other parsing. When the
command finds `gh` on its `PATH`, it writes into the private folder of the run
a `bin` folder with the `gh` wrapper, and an environment file, which the runner
applies to each agent process, with a `PATH` that starts with that folder. When
the command starts, it opens one fixed loopback origin, which forwards each
request to the current serve. It registers the Mokly MCP server as
`mokly mcp`, with that origin in `MOKLY_SERVE_ORIGIN`. The command writes each
of its own warnings from one typed list, `ConnectWarning`, in which each case
gives its fixed words and passes its reason to the redactor as input. A
`tracing` layer writes each warning and error with a message of the runner
crates and the Mokly crates as a redacted warning line, as one input part. It
skips an
event with no message, such as the error event of
`#[tracing::instrument(err)]`. Such an event repeats an error that its function
returns, and the command prints that error itself. Before any thread
starts, the command removes `MOKLY_CONNECT_CODE` and `MOKLY_ENDPOINT` from its
own environment, because the runner copies that environment into each agent
process. In the same step, it keeps only the absolute entries of each search
variable that [Secrets](../../docs/protocol/mokly-connect.md#secrets) names, in
their order. It keeps `PYTHONUSERBASE` only when its value is absolute, and
`BASH_ENV` only when its value is absolute and holds no `$` and no backquote.
It removes a variable that has nothing left or that fails its check. An unset
variable stays unset, and the command prints no warning. It changes no other
variable, such as `NODE_OPTIONS`. Every child process inherits the result:
serve, the CLI probes, Git, the agent processes, and the runner helpers. So no
child finds a program, a library, or a module in the work tree through a
relative or empty entry of these variables.

The hidden `mcp` command serves the Mokly MCP tools of the `mokly-mcp` crate on
standard input and output. `list_entries` lists the catalogue entries.
`render_entry` makes a PNG picture of one view. `build_errors` waits for
serve to settle and reports rebuild and render failures. The top-level help
and the CLI guides do not list the command. `mokly mcp --help` prints its own
help, and a snapshot test checks it. The
command takes no options of its own. Like `connect`, it builds only on Unix,
and on another platform `mokly mcp` fails with `cli-invalid` as an unknown
command. The binary starts it before `options::validate`. It reads
`MOKLY_SERVE_ORIGIN`, `MOKLY_BROWSER`, and `PATH`, composes the server with the
system services, and exits 0 when standard input ends. Its standard streams
are in blocking mode from the start, so an empty input pipe is not the end of
standard input. It gives the server its
environment, of which each picture browser gets only the variables that it
needs, and whether its effective user is root, as whom each picture browser
starts without Chromium's sandbox. A `tracing` layer writes each warning and
error with a message of the Mokly crates as one plain, redacted warning line
on standard error, such as the warning that the picture browser runs without
Chromium's sandbox. On SIGTERM, SIGINT or SIGHUP, it ends as at the end of
standard input: it stops each running call, so each browser ends and each
profile folder goes, and then it exits 0. Its handlers take these signals
before it reads standard input. It exits 1 with
one error line when its runtime, its signal handlers or its HTTP client cannot
start, or when standard input or standard output fails. The
[MCP server contract](../../docs/protocol/mokly-mcp.md) and the
[MCP pictures](../../docs/protocol/mokly-mcp-pictures.md) give its
requirements.

The hidden `host` command hosts one checkout for a program on the same
computer, such as
`mokly host --host-origin app://example --state /data/host/3f2a`. The
[local host contract](../../docs/protocol/mokly-local-host.md) gives its
requirements. The command runs serve and talks to the program in JSON lines
over its standard streams. It runs no agent runner and keeps no record of
agent sessions, so it writes no `agent` or `event` line and takes no session
request. The top-level help and the CLI guides do not list the command.
`mokly host --help` prints its own help, and a snapshot test checks it. The
help hides the global `--debug-timings`. The command accepts that flag and
ignores it. Like `mcp`, it builds only on Unix, and on another platform `mokly host` fails with
`cli-invalid` as an unknown command.

`--host-origin` and `--state` are required. The grammar parses
`--host-origin` with the host origin rule of Serve, so each error of that rule
has the same detail. A missing value, or a `--state` that is not absolute,
fails with `cli-invalid`. `--config` and configuration discovery work as in
Serve. The checkout is the Git work tree that holds the configuration. The
command fails with `git-failed` outside a work tree, when the configuration is
outside the work tree that Git reports, and in a repository with no commit.
The other failures before `hello` are `config-missing`, `config-invalid`, and
`server-failed`. Each failure prints one plain error on stderr and exits with
status 1. Before `hello`, the command creates the `--state` folder. When it
cannot create the folder, it writes the state folder warning of the
[standard error rules](../../docs/protocol/mokly-local-host-streams.md#standard-error).
Then it writes `hello` and starts serve as usual.

Stderr always uses plain mode, also with `MOKLY_OUTPUT=rich` or a terminal.
Stdout carries only the protocol lines. Each line is one JSON object, ended by
LF, and the command flushes stdout after each line. The command writes these
lines directly to stdout, not through the redactor, so the `id` of a request
comes back as the same JSON string. The shared serve code writes all its other
text to stderr. The `mokly-host-stdout` thread writes stdout, and the
`mokly-host-stderr` thread writes stderr. The command hands each line to these
threads and does not wait for the write. Thus a program that stops reading
cannot block the lifeline, the signals, or the supervision of serve. While
the program does not read, the waiting lines follow the
[unread output rules](../../docs/protocol/mokly-local-host-streams.md#unread-output).
Each thread writes its lines in order. A new `serve` or `branch` line replaces
the waiting line of its type and goes to the end, so at most one line of each
of these types waits. `hello`, `goodbye`, and the answers stay, in order, up
to the end of the command. When the waiting answers pass 16 MiB, LF included,
the command writes the answer limit warning on stderr once, and ends as at the
end of standard input. Stderr keeps at most 1 MiB of waiting text. It drops each
text that does not fit in that limit, and later writes the dropped lines
warning, before the next text or alone. A line that a thread has taken for its
write does not count against these limits.

After `hello`, with `hostVersion` 1 and the CLI version, the command writes
the current `serve` and `branch` lines. Then it writes a new line of a type
only when its value changes. The `serve` states are `starting`, `ready` with
the loopback `url`, `stopped` with `retryInSeconds` after an exit with status
0, and `failed` with `retryInSeconds` and `message` after a failed launch or an
exit with another status. A `stopped` line has no `message` field. After a
failed launch, `message` is the reason of the `could not start` warning,
redacted, with its control characters escaped, and cut at 64 KiB on a UTF-8
boundary. After a failed exit, `message` is the last plain error block that
serve wrote to stderr before the exit, redacted and cut at 64 KiB on a UTF-8
boundary. An error
block starts at a `[mokly/` line that is not a warning, and a warning line or
the next block ends it. A stderr line longer than 64 KiB becomes one warning
and ends the block. When that line starts an error, the command keeps no
block, so `message` is null. The command keeps the block only when serve
reported the failure with its `failed` JSON line, or when serve wrote no known
state line, as a refusal before start does. The known state lines are
`listening`, `ready`, and `stopped`. After a known state line and no `failed`
line, serve crashed or was killed, and `message` is null, also when stderr
held an earlier error. `message` is also null after a failed exit when serve
wrote no error block.

The command starts serve with the rules of connect's serve, which the
paragraphs above give: the CLI of the checkout or the bundled binary, port 0,
the value of `--host-origin`, the JSON reporter, a lifeline pipe, and the
restart delays of connect. A `start-serve` request with a string `id` gets
`{"type":"answer","id":I,"result":null,"error":null}`. When serve waits for its
next start after a `stopped` or a `failed` line, serve starts at once after
that answer. In another state, the request changes nothing. When that answer
passes the 16 MiB limit of waiting answers, the command writes the answer
limit warning, ends, and does not start serve. A line with a string `id` and
a string `type` that the command does not know gets an answer with the code
`unknown-request` and the message `The request type is not known.` The
command compares the member names as bytes, so a member name with a lone
surrogate escape such as `\uDEAD` does not stop the answer. A line with a
readable string `id` gets
`invalid-request` when the command cannot read the rest of the line. Examples
are a missing `type`, a `type` that is not a string, a `type` of `1e400`, and a
repeated `type` member. A line with no readable string `id` gets no answer. A
repeated `id` member counts as no readable `id`. A request line holds at most
1 MiB (1,048,576 bytes) before its LF. The command skips a longer line with no
answer, writes the request line warning on stderr, and reads the next line, as
the [request rules](../../docs/protocol/mokly-local-host.md#requests) give.

Standard input is the lifeline of the command. The command reads it on the
`mokly-host-stdin` thread. When a signal interrupts a read, the thread reads
again. End-of-file or a read error ends the command as `SIGTERM` does. Bytes
after the last LF are no request. On `SIGINT`, `SIGTERM`, `SIGHUP`, or the end
of standard input, the command hands `goodbye` to its stdout thread, stops
serve, and exits with status 0. It writes no line after `goodbye`. Before it
exits, it waits up to one second for each output thread to finish its writes.
After a forced stop, it does not wait. The lines that still wait after that
wait are lost, and the last line can stop before its LF. So output without
`goodbye` lost lines, as the
[end rules](../../docs/protocol/mokly-local-host-streams.md#lifeline-and-ends)
give. A second signal within one second is a copy of the first, as in
`connect`. The end of standard input and the end at the
answer limit count as the first signal when no signal came before. A later
signal ends serve at once. Before the
command starts, the binary removes `MOKLY_LIFELINE` from its environment, so
no child inherits it. In the same step, it keeps only the absolute entries of
each search variable, with the rule of `connect`, so serve and Git get no
relative or empty entry.

## Quick Start

```bash
cargo run -p mokly-cli --bin mokly -- --help
cargo run -p mokly-cli --bin mokly -- --version
cargo run -p mokly-cli --bin mokly -- build --help
cargo run -p mokly-cli --bin mokly -- skills install --help
```

The [CLI guides](../../docs/guides/cli/serve.md) show each command in use.

## Development

See the [CLI test guide](./tests/README.md) for crate tests, the design matrix,
and process-recovery fixtures. Publish cleanup tests cover the allocated
private directory and symbolic-link boundaries. The Windows MSVC binary
reserves an 8 MiB main-thread stack through its linker settings in
[`build.rs`](./build.rs), matching Linux and macOS main-thread headroom.
`build.rs` also embeds `MOKLY_NATIVE_BUILD`, a new nonce for each native build,
in the build identity of the render store. Linux adds the digest of the running
executable. Other targets use only the nonce, so `build.rs` names an invocation
marker that never exists. Cargo then runs the build script and relinks the
binary on every build of those targets, also when only a dependency feature
changed.

### Key Code

- [`src/main.rs`](./src/main.rs) and [`src/entry.rs`](./src/entry.rs) start
  the binary, select the command and the reporter, and map the result to the
  exit status.
- [`src/publication_target.rs`](./src/publication_target.rs) resolves the
  upload credential and Plan URL. It registers tokens with the redactor
  after each read or rotation and before the command reports errors.
- [`src/publication/command.rs`](./src/publication/command.rs) checks the
  checkout, resolves the Plan URL, runs the build, and checks the checkout
  again before upload.
- [`src/allocator.rs`](./src/allocator.rs) defines the `PurgeDelay` boundary
  and its mimalloc implementation, `MimallocPurgeDelay`. `Source::finished`
  calls `return_freed_memory_sooner` after each ready Changes result. Only the
  first call in a process sets the 30 ms default purge delay. On Linux, the
  file also defines the `TransparentHugePages` boundary and its implementation,
  `ProcessHugePages`. `main` in [`src/main.rs`](./src/main.rs) calls its
  `turn_off_by_default` during single-threaded startup, after the standard
  streams are blocking. It turns off transparent huge pages through
  `mokly_platform::huge_pages`.
- [`src/standard_streams.rs`](./src/standard_streams.rs), on Unix only,
  defines the `StatusFlags` boundary, which reads and writes the file status
  flags of one `StandardStream`, and `SystemFlags`, its implementation with
  the `fcntl_getfl` and `fcntl_setfl` calls of `rustix`. `make_blocking` is
  the first call of `main`. It clears only `O_NONBLOCK` on standard input,
  output and error, in that order. `Errno::BADF` means a closed descriptor and
  gives no warning. On Linux and macOS, the Rust runtime opens `/dev/null` on
  a closed descriptor 0, 1 or 2 before `main`, so the step sees the null
  device there. Each other error adds one warning line, and the loop goes on.
  `make_blocking` returns the lines and writes none. `entry::main` writes them
  through `SystemTerminal` after it parses the command line, unless the
  command line asks for help or the version. A Connect runner helper gets them
  before it starts. In debug builds, the `stream-flags` value of
  `MOKLY_TEST_STATIC_FAULTS` makes each flag call fail with `EPERM`, through
  [`src/test_faults/stream_flags.rs`](./src/test_faults/stream_flags.rs).
- [`src/grammar.rs`](./src/grammar.rs) defines `Cli`, `Verb`, and `Common`,
  the clap grammar, and [`src/options.rs`](./src/options.rs) normalizes
  options and environment fallbacks. `Publish.token` and `Environment.token`
  hold a `mokly_publish::redaction::Secret`, so `Debug` output never shows a
  token. `Serve.host_origin` holds the `HostHeaders` of `mokly-server` that
  the grammar builds from the `HostOrigin` of `mokly-model` for
  `--host-origin`. [`src/grammar/hidden.rs`](./src/grammar/hidden.rs) defines
  `Connect`, `Mcp`, and `Host`, the options of the hidden commands.
  `Host.host_origin` holds the `HostOrigin` that `host_origin_value` of
  [`src/grammar/values.rs`](./src/grammar/values.rs) parses with the same rule
  as the `--host-origin` of Serve. [`src/parsing.rs`](./src/parsing.rs) lists
  `--state` as a value option. `Failure` of [`src/errors.rs`](./src/errors.rs)
  gives the `cli-invalid` failures `HostOriginRequired`, `HostStateRequired`,
  and `HostStateAbsolute` of `host`. `host_help` hides the global
  `--debug-timings` in the help of `host`.
- [`src/skills_options.rs`](./src/skills_options.rs) defines the `skills`
  command group and the options of `skills install`.
- [`build.rs`](./build.rs) finds each folder under `skills/` with an entry
  named exactly `SKILL.md`, also on a case-insensitive filesystem, and emits
  the sorted list that [`src/embedded_skills.rs`](./src/embedded_skills.rs) embeds.
- [`src/command_suggestion.rs`](./src/command_suggestion.rs) selects recovery
  commands from the public clap definitions.
  [`src/value_choices.rs`](./src/value_choices.rs) reads the accepted values
  of an option from an invalid-value error, which the plain line and the rich
  hint list.
- [`src/entry_skills.rs`](./src/entry_skills.rs) selects the scope, skills, and
  agents, then reports each target's result.
  [`src/skills_install.rs`](./src/skills_install.rs) finds the repository root,
  checks the existing skill, and installs the embedded file.
- [`src/build_prepare.rs`](./src/build_prepare.rs) prepares the head graph,
  records the input digests, and captures the head for head-only builds.
- [`src/build_changes.rs`](./src/build_changes.rs) prepares the base and runs
  the comparison pass before strict validation.
- [`src/static_build.rs`](./src/static_build.rs) opens the protected stage,
  releases idle sidecars after a view pass, closes assembly, and checks the
  inputs before installation.
- [`src/render_runtime.rs`](./src/render_runtime.rs) creates the render cache
  and composes the shared JavaScript and HTML rendering services of one
  command. It adds the bundle store to the pool and returns the command's
  cache reporter for the Changes of `build` and `publish`. It also composes
  the host and process-limit estimate for default sidecar admission, and it
  wraps the render workers of the command in `CaptureWorkers`. It puts the
  Node that `node_executable::selected` of `mokly-compare` gives in
  `Launch.node`, and the sidecar factory resolves that value at each start.
  `Services::with_profile` takes the explicit `CommandProfile`, which selects
  the pool's `Recycling`, the heap growth request of `NodeFactory`, and the
  `end_service` mark of the runtime. Serve passes `CommandProfile::Serve`.
  [`src/static_setup.rs`](./src/static_setup.rs) uses `one_shot_services` in
  [`src/one_shot_runtime.rs`](./src/one_shot_runtime.rs) for `build` and
  `publish`. That function shares their diagnostics and cache reporting and
  passes `CommandProfile::OneShot`. When the command includes Changes,
  `static_setup` enables one-way render cache sharing from head to base. The
  [command profile tests](./tests/changes_support/command_profile_tests.rs)
  build both profiles through these functions. They check the render limit
  of each composed pool, the `end_service` mark of each runtime, the heap
  request that a launched sidecar receives, and the capture pool used for
  early renders in Serve.
- [`src/capture_workers.rs`](./src/capture_workers.rs) defines
  `CaptureWorkers`, which forwards ordinary reads to its inner render workers
  and runs the capture window and Serve's early renders on its capture pool.
  `PoolCaptureCapacity` reads the
  current admission bound of the process pool, which limits each capture
  window. For `build` and `publish`,
  `CountedWorkers` wraps them and gives each capture pass an observer, to which
  the graph's capture jobs report each document that renders.
- [`src/render_counts.rs`](./src/render_counts.rs) defines `CaptureCounts`
  and `CountedComparison`, which give each head and base capture its total
  from the side's render plans and report each count to the one-shot reporter.
  The fallback head render pass does not count.
- [`src/bundle_runtime.rs`](./src/bundle_runtime.rs) composes the bundle store
  of one command over a `DiskCache` that the command's cancellation stops,
  and maps each store outcome to its warning lines.
- [`src/render_store_runtime.rs`](./src/render_store_runtime.rs) composes the
  render store of Serve: the paused `DocumentWriter` over the `renders` kind,
  its `Startup` identity, its warning lines, and the binding of its
  `WriteReadiness` to the current Changes status.
- [`src/changes_runtime.rs`](./src/changes_runtime.rs) composes the Changes
  service of `build` and `publish`. Its `reporter` gives the one-shot
  `OnceReporter` that the bundle store shares.
- [`src/cache_directory.rs`](./src/cache_directory.rs) defines
  `ServeDirectory`, the cache directory announcement of the bundle cache and
  the render store in Serve. It writes through `Terminal::cache_notice` of
  [`src/terminal.rs`](./src/terminal.rs), which writes at once by default.
- [`src/entry_serve.rs`](./src/entry_serve.rs) and
  [`src/serve.rs`](./src/serve.rs) compose, prepare, and close Serve.
  `entry_serve.rs` passes the terminal output of Serve to
  `ServeServices::new`. Inside the serve phase, it calls `Progress::ready`
  with the readiness layout and then `ServeTerminal::ready` with the listening
  URL.
- [`src/serve_progress.rs`](./src/serve_progress.rs) defines `ServeProgress`,
  the one terminal owner of Serve. It erases progress before each durable
  line, holds one cache notice until `Progress::ready` writes the readiness
  layout, and drops that notice when startup fails or is cancelled.
  [`src/serve_diagnostics.rs`](./src/serve_diagnostics.rs) defines
  `ServeDiagnostics`, which redacts each diagnostic line of Serve once,
  bounds it in rich mode, and writes it through `ServeProgress`.
- [`src/diagnostic_lines.rs`](./src/diagnostic_lines.rs) defines
  `DiagnosticLines`, the diagnostic stream of a command. Sidecar diagnostics
  arrive through `Diagnostics::emit` as a `MessageText`: the words of the
  sidecar host and of a sidecar error stay fixed, and the text of the
  sidecar child process is input. Mokly's own warnings arrive through
  `DiagnosticLines::line` as a `Message`. So the fixed words of both print
  unchanged.
- [`src/serve_terminal.rs`](./src/serve_terminal.rs) defines `ServeTerminal`,
  which writes the JSON state lines to stdout and sends the plain text of
  Serve to stderr when the binary selects `Reporter::Json`.
- [`src/serve_state.rs`](./src/serve_state.rs) defines `NativeServeState`,
  which gives the host origin and the failure text to the `GraphDocuments` of
  each catalogue state, and `serve_delivery::create` gives the same host
  origin to the `Application`.
- [`src/serve_rebuild.rs`](./src/serve_rebuild.rs) defines `ManualRebuilds`,
  the serial rebuild loop, which writes each transition to the rebuild record,
  and `RebuildReporter`, the terminal boundary of each rebuild result, which
  also words a failed rebuild for the record.
  [`src/serve_rebuild_action.rs`](./src/serve_rebuild_action.rs) runs one
  rebuild and returns its `Outcome`.
- [`src/error_blocks.rs`](./src/error_blocks.rs) defines `ErrorBlock`, one
  printed error with its `Code`. `Style::block` renders it, and
  `error_blocks::records` turns the blocks of the plain style into the
  diagnostics of the build state. `build_output::failure_blocks` and
  `serve_errors::failure_blocks` give the blocks of a failure, and
  `serve_errors::render_failure` those of a failed render.
- [`src/serve_services.rs`](./src/serve_services.rs) shares one pool and
  cache across Serve preparation and live views. It gives the sidecar gate
  the command's `DiagnosticLines` stream. `ServeServices::new` takes that
  `ServeOutput` and creates the one announcement flag of the Serve process.
  `ServeServices::head_published` sets the flag that gives each later head
  preparation the `ServeEdit` capture mode. `entry_serve.rs` calls it after
  the first successful publication and the readiness timing span. That call
  also ends the cold source wait of eager base preparation. Its
  `AttemptPreparation` starts, adopts, and discards the eager base
  preparation of each head attempt through `EagerStarts`. Each attempt runs
  `Runtime::expand_storybook_roots` before that start, so eager preparation,
  discovery, and the watch plan use the roots from `main.*`.
  [`src/serve_delivery.rs`](./src/serve_delivery.rs) passes that flag to the
  base caches of Serve Changes. Its `states` composes the `NativeEagerFactory`
  and gives it to `EagerStarts::configure` with the configured sidecar size.
- [`src/serve_pool.rs`](./src/serve_pool.rs) defines `ServePool`, which puts
  the admission gate around the shared pool. Its narrow `BaseCompletion`
  capability schedules the return pass. Each head or base handle passes the
  caller's `RenderClass` to the gate and runs the admitted call through
  `SidecarPool::request_claimed`. A handle forwards a store-served record to
  `SidecarPool::record_served_render` without admission or a write lease.
  `ServePool::new` registers the wake of the return worker for head return
  only. `PoolScheduling::eager_pool` gives eager preparation a handle whose
  calls take eager admission until the classification adopts the preparation.
  It also registers that wake through `PoolCapacity::observe_admission`, so a
  Serve without eager preparation receives no pool admission wakes.
- [`src/serve_gate.rs`](./src/serve_gate.rs) defines `Gate`, which admits each
  call with a `CallClaim` from `PoolCapacity::try_claim`. Waiting
  `RenderClass::Background` calls go after the other waiting head calls, and
  base calls also wait for every foreground request. `Gate::acquire_eager`
  admits one eager call at a time with `PoolCapacity::try_eager_claim`, and
  only while no head call waits and no whole HTTP render runs.
  `EagerAdmission::allowed` of
  [`src/serve_eager_admission.rs`](./src/serve_eager_admission.rs) refuses
  eager calls at a capacity of one, and at two or three until the last view
  starts. The gate answers the `ReturnAdmission` check and reports each failed
  step and the disable warning.
- [`src/serve_return.rs`](./src/serve_return.rs) starts the
  `mokly-head-return` worker. The worker holds only weak handles and runs one
  `maintain_head_return` step at a time while admission is ready.
- [`src/serve_lifecycle.rs`](./src/serve_lifecycle.rs) holds the startup
  helpers of Serve, such as the Tokio runtime and the progress animation, and
  `ServeLifecycle`, which orders observer shutdown, busy-worker cancellation,
  and idle-worker shutdown.
- [`src/serve_lifeline.rs`](./src/serve_lifeline.rs) holds the lifeline of
  Serve. `choose` returns the `Lifeline` for the value of `MOKLY_LIFELINE` and
  the kind of stdin, or the `Warning` that explains why Serve runs without one.
  `input` reads the kind of stdin with `fstat`: a FIFO or a socket is
  `Input::Pipe`. On Windows, `input` is `Input::Unsupported`, so each value
  that is not empty gives the Windows warning. `Warning::line` formats the
  warning from fixed text only, so it takes no redactor. On Unix, the watch
  reads stdin through the trait `LifelineStdin`, whose `read` returns the
  count of bytes, 0 at end-of-file, or the `Errno`.
  `UnixStdin` is the system reader: it reads fd 0 with `rustix::io::read` into
  a buffer of 512 bytes. Tests use the `unimock` api `LifelineStdinMock`.
  `start` takes the lifeline, a boxed `LifelineStdin`, and the stop sender. It
  runs the `mokly-lifeline` thread, which reads past bytes and interruptions,
  ignores the bytes, and sends the stop request at end-of-file or at a read
  error other than `EINTR`. Nothing joins the thread.
  [`src/serve_signals.rs`](./src/serve_signals.rs) starts the lifeline thread
  with `UnixStdin` and then the signal handlers. A failed thread start fails
  Serve as a failed signal handler does.
- [`src/serve_trace.rs`](./src/serve_trace.rs) installs the
  `--debug-timings` layer of every command and writes its records.
  [`src/serve_trace_fields.rs`](./src/serve_trace_fields.rs) holds the
  bounded allow-lists of the record fields, such as the `cache` values, the
  view comparison reuse fields, and the `render.store` state fields.
- [`src/serve_controls.rs`](./src/serve_controls.rs) maps the keys of rich
  watched Serve to its shortcuts and owns raw mode. Closed or failed terminal
  input ends the key reader but does not stop Serve. Serve shutdown waits for
  the key reader only for a bounded time. On Unix,
  [`src/serve_keyboard_unix.rs`](./src/serve_keyboard_unix.rs) reads the
  terminal and [`src/serve_keyboard_keys.rs`](./src/serve_keyboard_keys.rs)
  decodes its keys. On Windows, `serve_controls.rs` reads Crossterm key events.
  Its `open` finds the browser opener with `mokly_platform::programs::find`.
- [`src/build.rs`](./src/build.rs) defines `BuildService` and
  `CatalogueBuild`, which validate and render the catalogue before static
  output.
- [`src/static_build.rs`](./src/static_build.rs) defines `StaticBuild`, the
  shared pipeline between rendered catalogues, static assembly, and
  transactions. It checks the assembly warnings, such as `detail-size`, for
  `--strict` before installation.
- [`src/one_shot/mod.rs`](./src/one_shot/mod.rs) defines `Lines`, the one
  terminal owner of `build` and `publish`.
  [`src/one_shot/phases.rs`](./src/one_shot/phases.rs) reports the phases,
  the warnings, and the Changes result, and holds the cache directory line
  while the head renders. [`src/one_shot/progress.rs`](./src/one_shot/progress.rs)
  owns the progress timer and upload round updates.
  [`src/one_shot/counts.rs`](./src/one_shot/counts.rs) formats counts for the
  spinner and schedules plain updates. [`src/one_shot/mode.rs`](./src/one_shot/mode.rs)
  selects the mode. [`src/one_shot/redraw.rs`](./src/one_shot/redraw.rs)
  ends an open redraw line before each stderr write.
  [`src/one_shot/output.rs`](./src/one_shot/output.rs) writes the durable
  results and the recovery paths.
- [`src/publication/mod.rs`](./src/publication/mod.rs) holds the
  `StaticOutput` adapter and the publish orchestration.
- [`src/output.rs`](./src/output.rs), [`src/codes.rs`](./src/codes.rs), and
  [`src/redaction/mod.rs`](./src/redaction/mod.rs) select the reporter, fix the error
  categories and recovery copy, and redact tokens and terminal controls.
  `select` in `output.rs` returns `Reporter::Text` with a `Mode`, or
  `Reporter::Json` for Serve with `MOKLY_OUTPUT=json`. `Mode::warning_prefix`
  gives the warning prefix of each mode, `[mokly/warning]` in plain mode or
  an indented `!` in rich mode, with the space before the text, which the
  build, Serve, and cache warning writers share. Each terminal line is
  a `Message` of fixed, computed, and input parts. A fixed part is a
  `Fixed`: a string literal compiled into the binary, which only the
  `fixed!` macro of `mokly-model` builds, so no runtime text can
  become fixed. A computed part is a value whose type implements
  `Computed`, such as an integer, a `SocketAddr`, or a newtype whose doc
  comment proves that its text holds no input, such as `MoklyVersion` for
  `VERSION`. An input part holds every
  other text. `Message::text` and `Message::text_with` in
  [`src/redaction/message_text.rs`](./src/redaction/message_text.rs) add the
  `MessageText` of a diagnostic or an error that another Mokly crate writes:
  each fixed part as fixed copy, with `Message::line_feed` for each of its
  line feeds, each input part as input, and each part that does not print as
  a part that the match reads and the writer leaves out. `Message::block`
  in [`src/redaction/block.rs`](./src/redaction/block.rs) adds the lines of
  one input, such as the lines of one cause, each after an indent: fixed
  copy before the first line, and layout before each later line. Layout
  prints as fixed copy does. `Redactor::redact` hides each secret occurrence
  that overlaps an input part in one of three texts of the message, each
  with the layout and without it, which
  [`src/redaction/searched.rs`](./src/redaction/searched.rs) builds: the
  text that every part holds, the text that does not print included, the
  text of the parts that print, and that text with each escaped value in its
  printed form. It escapes the control characters of input and each line
  feed that `Message::line_feed` adds to a line of the one-line layout,
  writes each escaped value of another Mokly crate in its own form after the
  match, and returns `SafeText`. A hidden
  occurrence prints one marker at its first byte that prints, and no marker
  when none of its bytes prints. `SafeText` is the only text
  that `Terminal` and the `connect` `Output` trait accept, and each of its
  methods, such as the display width bound `SafeText::bounded`, only removes
  text or adds fixed, computed, or safe text. The redactor collects the
  `--token`, `--code`, and `MOKLY_TOKEN` values before validation, so it
  also redacts a malformed value. `Redactor::with_secret` adds one more
  secret: the binary adds the `MOKLY_CONNECT_CODE` value, and `connect` adds
  the code of its settings and, after the exchange, the link token.
- [`src/computed_values.rs`](./src/computed_values.rs) defines the computed
  newtypes `PhaseDuration`, `ServeDuration`, `ClockTime`, and `ServeUrl`,
  which format elapsed times, clock times, and the Serve URL from values
  that Mokly measures or binds.
- [`src/tag_prefixes.rs`](./src/tag_prefixes.rs) holds the rule that leaves
  the implementation tags of Mokly's crates, such as
  `[mokly-catalogue/config-missing] `, out of a terminal line.
  `without_prefixes` applies it to the printed text of a `MessageText`, and
  each piece that it cuts stays in place as a part that does not print, so
  the redactor still matches a secret that holds tag text. `untagged`
  applies it to a library text that prints as input, and
  `without_leading_tag` leaves out only the tag at the start of a producer's
  text, as a part that does not print, so each value keeps its bytes.
- [`src/cause_lines.rs`](./src/cause_lines.rs) splits the text of one cause
  of the `MOKLY_DIAGNOSTIC=1` cause chain into its detail lines, without
  tags. Each line keeps the tag text that it holds as text that does not
  print, and a last line that prints nothing joins the line before it as
  such text. The chain adds the lines of each cause with `Message::block`,
  so a secret that crosses a line break of a cause matches.
- [`src/changes_static.rs`](./src/changes_static.rs) checks input evidence
  and admits the base graph for the view pass.
- [`src/changes_diagnostics.rs`](./src/changes_diagnostics.rs) presents
  comparison failures and unavailable Changes, and adds the scripts hint to
  every base failure after a scripts-off install.
- [`src/changes_base.rs`](./src/changes_base.rs) defines `NativeBase`, the
  base provider of every command. With a `Freshness`, it samples the checkout
  identity before its first base read and records the evidence of the
  preparation. Serve starts the early renders of a fresh base when the base
  graph preparation ends. Its `NativePhases` of
  [`src/changes_base_sources.rs`](./src/changes_base_sources.rs) split the
  source phase, which needs no head dependency evidence, from
  `validate_sources`, which selects the dependencies and validates the graph.
  `NativePhases::validate` prepares the graph without document work, and
  `NativePhases::admit` admits that work after head usage.
  `configured_sidecar` in the source phase tells whether one configuration
  needs a sidecar. A renderer, a `postcss` module, a local stylesheet under
  the Vite adapter, or a read of `main.*` before discovery that has not run
  makes it true. On the working configuration, it selects the early lease of
  an existing extraction. The working configuration has already run its reads
  of `main.*`, so only a base configuration meets the last condition. On the
  base configuration, it selects the dependency step, as a discovered entry
  module or stories file does. For a base configuration that reads `main.*`
  before discovery, the source phase returns no inventory. `validate_sources`
  then runs the dependency step, with
  [any base install](../../docs/protocol/mokly-comparison-packages.md#javascript-package-selection),
  and the graph-preparation admission when the preparation has one. After
  them, it runs `Runtime::expand_storybook_roots` with the base runtime, and
  then it discovers.
  `NativeBase::source_generation` in that file loads the base configuration
  and keeps the working `sourcePackages` entries beside it, in
  `ResolvedModules.working_source_packages`.
  [`src/changes_source_admission.rs`](./src/changes_source_admission.rs)
  defines `SourceAdmission`, and
  [`src/serve_eager_source_gate.rs`](./src/serve_eager_source_gate.rs)
  defines `SourceWait`, which holds the cold wait until `StartupSources`
  records the first successful readiness or the preparation is cancelled.
  [`src/changes_validation_admission.rs`](./src/changes_validation_admission.rs)
  defines `GraphPreparationAdmission`, the check before base graph validation.
- [`src/base_dependencies.rs`](./src/base_dependencies.rs) defines
  `NativeDependencies` and `DependencySources`.
  [`src/base_dependency_sources.rs`](./src/base_dependency_sources.rs) leases
  or builds the extraction and reads both clean dependency identities without
  head evidence. `NativeDependencies::prepare` then selects the tier with the
  adopted head evidence.
  [`src/base_dependency_selection.rs`](./src/base_dependency_selection.rs)
  holds the timing tier numbers and the configured module resolution.
- [`src/changes_freshness.rs`](./src/changes_freshness.rs) compares the HTML
  dependency inputs, gives their `base-dependencies` warning, and builds the
  `DependencySelection` of an HTML-only base. Its `SelectionRequest` and
  `PreparedDependencies` carry the selection of a sidecar base from the
  dependency step. It also checks whether a dependency fallback still allows a
  kept base, and it selects the working `node_modules` roots.
- [`src/serve_changes.rs`](./src/serve_changes.rs) defines `ServeChanges`,
  which owns the kept-base slot and the view comparison reuse service, and
  `Source`, one Serve comparison source. `Source::finished` accepts or
  discards the reuse attempt, and `Source::discarded` drops staging that
  `finished` never took. After it reports the result, `Source::finished` also
  schedules the sidecar return pass. `Source::settled` forwards to
  `RenderGeneration::prepare_render_reuse` on the original head of the source.
  `mokly-graph` owns what that hook prepares.
  `Source::pending` hands the eager
  preparation of its state to the usage pass, and `Source::settle_pending`
  cancels and joins it after the classification.
  [`src/serve_changes_native.rs`](./src/serve_changes_native.rs) resolves the
  base references and builds the runtime of each classification with its
  capture workers. Its `AttemptLookup` pins the merge base of the reference
  read of the same attempt, so a classification resolves no base reference
  again. Its `Source::comparison_attempt` begins one fenced reuse attempt.
  `Source::comparison_fence` includes the resolved render settings.
  [`src/serve_changes_classification.rs`](./src/serve_changes_classification.rs)
  defines `Source::classify_native`, which composes each classification with
  its `ServeBase` provider, its cancellations, and `AdoptingBase`.
  [`src/serve_capture_workers.rs`](./src/serve_capture_workers.rs) builds the
  separate capture pool of one Serve classification and runs its early
  renders on that pool.
  [`src/serve_delivery.rs`](./src/serve_delivery.rs) composes the one
  `comparison_reuse::MemoryComparisons` service. It also composes `UsagePass`,
  whose `UsageCapacity` gives both background stages the smaller of the worker
  count and the sidecar limit. It gives the writer's `WriteActivity` to
  `Workers`, `MemoryComparisons`, and `ChangesPass`.
- [`src/serve_base.rs`](./src/serve_base.rs) defines `ServeBase`, which finds,
  keeps, and releases the kept base, `BaseSlot`, the slot, and `ReleaseBase`,
  the release-only capability that each reader keeps.
- [`src/serve_base_cancel.rs`](./src/serve_base_cancel.rs) defines
  `BaseLifetime` and `PreparingBase`, the cancellation of fresh base work that
  detaches at the keep.
- [`src/serve_base_key.rs`](./src/serve_base_key.rs) defines `BaseKey`: the
  merge-base commit, a digest of the adopted render settings with their file,
  repository root, roots, authored inputs, and the digests of its local
  Storybook configuration inputs, and the effective install-scripts setting.
- [`src/serve_eager.rs`](./src/serve_eager.rs) defines `EagerStarts`, the
  attempt hooks of eager base preparation, and `PendingBase`, the pending
  result of one head attempt until its classification adopts it.
  `EagerAttempts::configure` keeps the factory only for a configured sidecar
  size of at least three.
  [`src/serve_eager_native.rs`](./src/serve_eager_native.rs) composes that
  work with its own lifetime, eager pool handle, and ordered record.
  [`src/serve_eager_task.rs`](./src/serve_eager_task.rs) runs it on one owned
  thread, which `PendingChanges::cancel_and_join` cancels and joins before it
  releases the pending inputs.
  [`src/serve_eager_sources.rs`](./src/serve_eager_sources.rs) and
  [`src/serve_eager_work.rs`](./src/serve_eager_work.rs) hold the source phase
  and the validation phase.
- [`src/serve_eager_events.rs`](./src/serve_eager_events.rs) defines
  `OrderedEvents`, the one ordered record of the statuses, steps, cache
  notices, warnings, and diagnostic text of pending work.
  [`src/serve_eager_reporting.rs`](./src/serve_eager_reporting.rs) replays it
  at adoption through the guarded output paths of Serve Changes, and
  [`src/serve_eager_diagnostics.rs`](./src/serve_eager_diagnostics.rs) routes
  the sidecar text of a pending base source root into it.
- [`src/serve_eager_base.rs`](./src/serve_eager_base.rs) defines
  `AdoptingBase`, which adopts one pending graph or prepares the base
  serially. [`src/serve_eager_evidence.rs`](./src/serve_eager_evidence.rs)
  checks the exact key, the head dependency evidence, and the working inputs
  before adoption, and
  [`src/serve_eager_adoption.rs`](./src/serve_eager_adoption.rs) releases each
  rejected pending graph.

- [`src/base_render_admission.rs`](./src/base_render_admission.rs) defines the
  admission boundary for a prepared base. Serve starts its early renders there.
- [`src/entry_connect.rs`](./src/entry_connect.rs) composes the system services
  of `connect`, installs the warning layer, checks the settings, creates the
  HTTP client, prepares the run, and runs `CommandLifecycle` with
  `SystemSignals`. Its `prepare` reads the configuration, the checkout, and the
  machine ID, and it prepares the runner inputs and the `gh` wrapper, before
  the exchange. [`src/entry.rs`](./src/entry.rs) runs a runner helper through
  `runner_cli`, or the `gh` helper through `gh_helper::run`, when
  `Helper::parse` matches the arguments, before any other parsing.
  `Helper::parse` reads the arguments as the operating system gives them, so
  the `gh` helper passes each argument of the call unchanged. It
  starts `connect` before `options::validate`, so `Settings::new` checks the
  connect values. Its `prepare_connect_environment` runs before any thread
  starts. It removes `MOKLY_CONNECT_CODE` and `MOKLY_ENDPOINT` from the process
  environment, calls `filter_child_search_paths`, and returns the endpoint.
  `filter_child_search_paths` filters each set variable of `SEARCH_PATHS` with
  `absolute_entries`. The dispatch of `host` calls it too.
  [`src/connect/environment.rs`](./src/connect/environment.rs) defines
  `SEARCH_PATHS`, the table of the search variables of the children. Each
  variable has a `SearchPathForm`: `List` with its separators, `Value` for
  `PYTHONUSERBASE`, or `BashEnv` for `BASH_ENV`. Each list splits at `:`.
  `LD_LIBRARY_PATH` also splits at `;`, and `LD_PRELOAD` also at a space, as the
  glibc loader does. `PATH` splits at `:` only, as `execvp` does. Its
  `absolute_entries(value, form)` keeps the absolute entries of a list in their
  order and joins them with `:`. It keeps a `Value` only when it is absolute. It
  keeps a `BashEnv` value only when it is absolute and holds no `$` and no
  backquote, because Bash expands the value before it reads the file. It returns
  `None` when nothing is left, and `filter_child_search_paths` then removes
  the variable.
- [`src/entry_mcp.rs`](./src/entry_mcp.rs) runs the hidden `mcp` command. It
  first installs the `WarningLayer` with `PlainWarnings`, which writes each
  warning in the plain mode through the redactor to standard error. It builds
  a runtime with two worker threads, reads the three variables, composes
  `McpTools` with `HttpServe`, `ChromiumCapture`, and `SystemProcessGroups`, and
  serves standard input and output with `StdioServer`. `ChromiumCapture` gets
  a `ServerProcess` with the environment of the process and the root check of
  `rustix::process::geteuid`. Before the serve, it takes SIGTERM, SIGINT and
  SIGHUP with the signal handlers of Tokio, and the first of them completes
  the stop future of the server. After the serve, it gives blocking work up to
  two seconds, so that a read of standard input that never ends cannot hold
  the exit.
- [`src/entry_host.rs`](./src/entry_host.rs) runs the hidden `host` command.
  It first starts the two output threads: `TerminalOutput::start`, which
  wraps `Stderr`, for stderr, and `queued_stdout` for stdout. When a thread
  cannot start, the command fails with `server-failed`. Then it installs the
  `WarningLayer` with a `WarningSink`, checks the `Settings`, loads the
  configuration, reads the checkout, and runs `CommandLifecycle` with
  `SystemSignals` and `StandardInput::new`, which gets the reporter. The
  signals and the lifecycle share one monotonic `SystemClock`. The lifecycle
  gets the `ProtocolOutput` of `queued_stdout` for the protocol lines.
  `TerminalOutput` is the `Output` of the shared connect code. It sends each
  text of that code, of the reporter, and of the tracing warnings, and each
  failure before `hello`, to the stderr queue. Before the exit, the entry
  calls `Drain::finish` on both queues, with up to one second each, or no
  wait after a forced stop. This final drain can still write the dropped
  lines warning.
  [`src/entry.rs`](./src/entry.rs) selects plain mode when the first argument
  is `host`. It removes `MOKLY_LIFELINE`, calls `filter_child_search_paths`,
  and dispatches `Verb::Host` to `entry_host::run`.
- [`src/host/`](./src/host/) holds the `host` command.
  [`settings.rs`](./src/host/settings.rs) defines `Settings`, which checks the
  required options. [`checkout.rs`](./src/host/checkout.rs) defines
  `checkout_detail`, the fixed text of each checkout failure.
  [`run.rs`](./src/host/run.rs) defines `Prepared`, the checked inputs,
  `HostRun`, and `Services`, which `HostRun` implements. `HostRun::run` takes
  a `ProtocolOutput`. `Services` runs the shared serve `Supervisor` and the
  branch watcher, answers each request, and writes `goodbye` before it stops
  serve. When an answer passes the answer limit, `Services` writes the answer
  limit warning once through the `Reporter`, and then ends the run as at the
  end of standard input.
  [`lifecycle.rs`](./src/host/lifecycle.rs) defines `Lifecycle`,
  `CommandLifecycle`, `StartupError`, and `RunExit`. `CommandLifecycle::run`
  opens the stop signals, builds the runtime with 2 worker threads, opens the
  input, and creates the state folder before the first line. A failure of the
  signals, the runtime, or the input is a `StartupError`, which the entry
  prints as `server-failed`. When the command cannot create the state folder,
  it writes a warning on stderr and continues. `run` builds the `Stop` with
  `Stop::with_clock` and the clock of the signals. `run` returns a `RunExit`,
  which holds the exit status and whether a later signal forced the stop.
  [`input.rs`](./src/host/input.rs) defines `InputSource` and
  `StandardInput`, which reads the lines of standard input on the
  `mokly-host-stdin` thread. `StandardInput::new` takes the `Reporter`. Its
  `forward` sends each complete request, writes the request line warning for
  a line above 1 MiB, and reads again after an interrupted read. It keeps at
  most 1 MiB of a line in memory.
  [`requests.rs`](./src/host/requests.rs) defines `Request` and `Action`,
  which read one request line. `Request::parse` first checks the JSON syntax
  of the whole line with `serde::de::IgnoredAny`. It then reads the `id` and
  then the `type` with `read_field`, one map visitor that compares each member
  name as bytes through `MemberName`. `Action::Unknown` is a string `type`
  that the command does not know, and `Action::Invalid` is a request whose
  `id` the command reads but whose `type` it cannot read as one string.
  The command writes the `HostLine`, `ServeState`, and `RequestError` types
  of [`mokly-host-protocol`](../mokly-host-protocol/README.md), the JSON of
  version 1 of the protocol. `ServeState::Stopped` has no message, and
  `ServeState::Failed` has an optional message. `RequestError::invalid` and
  `RequestError::unknown` give the two request errors. A test serializes the
  `HostRequest` of that crate and reads it with `Request::parse`.
  [`lines.rs`](./src/host/lines.rs) defines `Lines`, which serializes each
  line with its LF and sends it with its rule to the `ProtocolOutput`. It
  skips a repeated state and writes no line after `goodbye`. `Lines::answer`
  returns the `Enqueued` result of the answer. `waiting_rule` selects the
  waiting `Rule` of each line kind in a `match` with no wildcard arm, so a new
  line kind does not compile without a rule.
  [`writers.rs`](./src/host/writers.rs) defines `Pending`, `Queue`, `Drain`,
  and `spawn`. `spawn` starts one named writer thread. The thread takes the
  next unit from its `Pending` data under the queue lock, and writes it after
  it releases the lock. `Queue::enqueue` changes the waiting data and wakes
  the thread, and does nothing after the queue closes. After a write error,
  the thread discards the waiting data and closes the queue. `Drain::finish`
  closes the queue and waits up to an allowance for the thread to finish.
  [`stdout.rs`](./src/host/stdout.rs) defines `Rule`, `Enqueued`,
  `ProtocolOutput`, and `queued_stdout`. `queued_stdout` starts the
  `mokly-host-stdout` thread, which writes and flushes each line. Its waiting
  lines keep one `serve` and one `branch` line, each moved to the end when a
  new one replaces it. They count the bytes of the waiting answers, LF
  included, and `send` returns `Enqueued::AnswerBudgetExceeded` when these
  bytes pass 16 MiB.
  [`stderr.rs`](./src/host/stderr.rs) defines `Stderr`. `Stderr::start`
  starts the `mokly-host-stderr` thread. `Stderr::send` keeps at most 1 MiB of
  waiting text, and counts the lines of each text that it drops. The thread
  writes the singular or plural dropped lines warning before the next text, or
  alone when no text waits.
- [`src/connect/lifecycle.rs`](./src/connect/lifecycle.rs) defines `Lifecycle`
  and `CommandLifecycle`. `CommandLifecycle::run` opens the stop signals before
  it builds the runtime with 2 worker threads, and it runs the command in that
  runtime with those signals. After the command returns, it gives the runtime
  up to one second to drop the tasks that are left. The agent processes do not
  depend on that second, because the command has already waited for each of
  them to exit. Then `run` deletes the run folder, and it writes the cause of a
  failed deletion through the current redacting reporter of `WarningSink`. It
  keeps the stop signals open until after the deletion.
- [`src/connect/signals.rs`](./src/connect/signals.rs) defines `StopSignals`,
  the stop signals of one run, and `SignalSource`, which opens them.
  `StopSignals::next` returns the time of the next delivery in milliseconds,
  or `None` when the source ends. `SystemSignals` is the Unix source, and its
  `new` takes a monotonic `Clock`. Its `open` registers `SIGINT`, `SIGTERM`,
  and `SIGHUP` with `signal-hook` and reads them on its own thread. That
  thread stamps each delivery with the time of the clock and queues it. The
  queue keeps each delivery and its time while the thread that runs the
  command is busy. A test passes its own `SignalSource` or its own `Clock`.
- [`src/connect/run.rs`](./src/connect/run.rs) defines `Prepared`, the checked
  inputs, `Services`, the injected boundaries, and `ConnectRun`, which
  `Services` implements. `Services` opens the fixed origin and exchanges the
  code. Then `Services::connected` of
  [`src/connect/session.rs`](./src/connect/session.rs) runs the link, the
  serve and runner supervisors, and the branch watcher together, so that serve
  stops only after the runner. Its `serve_state` turns each `ServeStatus` of
  the supervisor into the serve state of the link. Both `ServeStatus::Stopped`
  and `ServeStatus::Failed` become the `stopped` state of the link.
  `Services::run` awaits `EmbeddedRunner::force_stop_agents` before it returns,
  after a forced stop, a graceful stop, an end from the host, a refused
  exchange, or a stop before the exchange. A forced stop drops the session
  first. `force_stop_agents` then kills each agent process that still runs.
  After a graceful stop or an end from the host, the runner has already closed
  its agents. So `force_stop_agents` ends only an agent process that is left,
  such as one of a runner start that a fault ended.
  [`src/connect/settings.rs`](./src/connect/settings.rs) checks the endpoint,
  the code, and the label.
  [`src/connect/checkout.rs`](./src/connect/checkout.rs) reads the Git checkout
  through `CheckoutReader`. Its `LocalCheckout` holds the work tree, the
  configuration, the branch, and the `HEAD` file, which `connect` and `host`
  share. `Checkout` adds the identity of the exchange to `Checkout.local`.
  `GitCheckout::read_local` reads only a `LocalCheckout`, and it fails with
  `CheckoutError::WorkTree` when the configuration is outside the work tree
  that Git reports. [`src/connect/state.rs`](./src/connect/state.rs)
  keeps the machine ID file and derives the checkout ID.
- [`src/connect/exchange.rs`](./src/connect/exchange.rs) defines `Exchange` and
  `HttpExchange`, which sends one bounded exchange request and classifies the
  answer as a link, a retry, or an `ExchangeFailure`.
  [`src/connect/backoff.rs`](./src/connect/backoff.rs) holds the delay sequence
  of the retries and of the serve and runner restarts. Its `Pause` and
  `Jitter` boundaries let tests skip real waits and fix the random part of each
  delay.
- [`src/connect/link.rs`](./src/connect/link.rs) bounds each dial at 30
  seconds, dials again with the same link token after each loss, and drops an
  unclaimed runner channel when its socket ends. After a stop request, it sends
  the goodbye and closes the socket only after serve stops.
  [`src/connect/handler.rs`](./src/connect/handler.rs) is the
  `MachineHandler` of each socket. It offers each runner channel to the runner,
  and it passes each screen request to `forward.rs`.
  [`src/connect/forward.rs`](./src/connect/forward.rs) streams a request from
  the link or from the fixed origin to serve over its own loopback HTTP/1.1
  connection. A link request gets the loopback `Host` of serve, and a request
  from the fixed origin keeps its `Host` and loses its hop-by-hop headers.
- [`src/connect/origin.rs`](./src/connect/origin.rs) defines `OriginBinder`,
  its `LoopbackOrigin`, and `Forwarding`, which shares the current serve
  address with the link and owns the fixed loopback origin. The listener of
  that origin serves HTTP/1.1 and passes each request to `forward.rs`. After
  a failed accept, it writes the accept warning through `WarningSink` and
  tries again after 1 second.
- [`src/connect/own_warnings.rs`](./src/connect/own_warnings.rs) defines
  `ConnectWarning`, the typed list of the warnings that the command writes
  itself. `ConnectWarning::line` gives the warning line. `Lines::warning`,
  `Reporter::warning` and `WarningSink::warning` take a case.
- [`src/connect/runner/`](./src/connect/runner/) embeds the agent runner.
  [`supervisor.rs`](./src/connect/runner/supervisor.rs) defines
  `EmbeddedRunner`, its `ComposedRunner` over `runner_cli::Composition`, and
  `RunnerSupervisor`, which writes the MCP file once and starts the runner
  again after each early stop. After the warning of each early stop,
  `RunnerSupervisor::run` awaits
  `EmbeddedRunner::force_stop_agents_for_restart` before the restart delay. A
  graceful stop or an end from the host lets that call finish. A forced stop
  drops that call with the session. `EmbeddedRunner::force_stop_agents` then
  waits for the same agent processes. `ComposedRunner` holds the
  current `runner_cli::AgentProcesses` handle and gives a clone to each
  `Composition` that it runs, through `Composition::with_agent_processes`. Its
  `force_stop_agents_for_restart` calls `AgentProcesses::force_stop` on the
  current handle, and replaces the handle with a new one only after that call
  returns. So the current handle holds every agent process of the run that can
  still run. The next runner start needs the new handle, because the runner
  refuses each agent start on a handle after its force stop. `ComposedRunner`
  implements the final stop, `EmbeddedRunner::force_stop_agents`, with the same
  call on the current handle, and it keeps that handle. So the runner refuses
  each later agent start. `AgentProcesses::force_stop` sends `SIGKILL` at once
  to the group of each registered agent process. That call returns after each
  of those processes has exited and been reaped, and after the runner has tried
  to remove the private files of each one. It has no time limit.
  [`settings.rs`](./src/connect/runner/settings.rs) defines `ClaudeLookup`,
  `PathClaude`, and `RunnerInputs`, the private folder of the run with the
  state and MCP paths. `PathClaude::find` finds `claude` with
  `mokly_platform::programs::find`. It builds the runner `Settings` from `Prepared`.
  `RunnerInputs::wrap_gh` writes the `gh` wrapper into the run folder through a
  `GhWrapper`, and it keeps the environment file for `AgentSettings.env_file`.
  `RunnerInputs::delete` removes that folder and returns the error when the
  removal fails.
  [`gh_wrapper.rs`](./src/connect/runner/gh_wrapper.rs) defines `GhWrapper`
  and `SystemGhWrapper`, which finds the real `gh` with
  `mokly_platform::programs::find` and writes the wrapper script and the
  environment file with private modes. It refuses a `PATH` or a run folder that
  the environment file cannot hold, with a `GhWrapperError` that `prepare`
  turns into a warning. Its `wrapper_folder` gives the folder of the wrapper in
  the run folder.
  [`gh_helper.rs`](./src/connect/runner/gh_helper.rs) defines `run`, which asks
  for the token of the turn with
  `runner_core::git_credentials::socket::request_from_environment`, and replaces
  the process with the real `gh` through `exec`. `gh` gets the token of the turn
  in `GH_TOKEN` when the token is usable, and else `NO_GITHUB_TOKEN`, a value
  that is no credential. It always gets `NO_GITHUB_TOKEN` in
  `GH_ENTERPRISE_TOKEN`. `gh` takes the credential of a call from these two
  variables before a saved login, so a saved login is never the credential of
  a call. `run` removes `GITHUB_TOKEN` and `GITHUB_ENTERPRISE_TOKEN`.
  [`channel.rs`](./src/connect/runner/channel.rs) defines `ChannelSlot`, which
  holds the newest unclaimed runner channel, and `LinkConnector`, the runner's
  `Connector`. Its transport prints the `agent` line from the first `hello`.
  [`helpers.rs`](./src/connect/runner/helpers.rs) defines `helper_commands`,
  the one `HelperCommands` value of the hidden arguments, `GH_ARGS`, the hidden
  arguments of the `gh` helper, and `Helper::parse`, which accepts exactly those
  arguments, with the real `gh` and the arguments of the call after `GH_ARGS`.
  [`mcp.rs`](./src/connect/runner/mcp.rs) defines `McpFile` and
  `SystemMcpFile`, which writes the `mokly` entry with `MOKLY_SERVE_ORIGIN`.
  `MOKLY_SERVER` is the name of that entry.
- [`src/warnings.rs`](./src/warnings.rs) defines `WarningLayer`, which writes
  each WARN and ERROR event with a message of a `runner_` or `mokly_` target
  through a `Warnings` writer. `connect`, `mcp`, and `host` install it.
  [`src/connect/warnings.rs`](./src/connect/warnings.rs) defines the
  `WarningSink` of `connect` and `host`, which writes each warning through the
  current `Reporter`, as one input part. In `connect`, it switches to the
  reporter with the link token after the exchange. It also carries the
  warnings of the origin listener and of the cleanup after the run.
- [`src/connect/serve/select.rs`](./src/connect/serve/select.rs) defines
  `CliProbe` and `SelectedCli`. It selects the CLI of the checkout, or else the
  running binary. [`src/connect/serve/launch.rs`](./src/connect/serve/launch.rs)
  defines `ServeLauncher` and `ServeProcess`. `SystemLauncher::new` takes the
  process groups. `SystemLauncher` starts serve with `--host-origin`,
  `MOKLY_OUTPUT=json`, and `MOKLY_LIFELINE=stdin`. It opens one lifeline pipe
  with `std::io::pipe` at the first start and keeps both ends until it drops.
  Each start gets a clone of the read end as its stdin. A failure of the pipe
  or of the clone is `LaunchError::Lifeline`. A failed `pipe` leaves no pipe,
  so the next start tries again. Its `Running` process holds the `JsonReport`
  of the start, built with the `Reporter` of that start. After the exit,
  `Running` drains the rest of serve's stdout through that report, for at
  most the 10-second stop limit. `ServeEvent::Exited` tells whether serve
  exited with status 0. It carries the last error block of serve's stderr only
  when the outcome of the report is `Failed` or `NoState`.
  [`src/connect/serve/process.rs`](./src/connect/serve/process.rs) owns the
  process tree of each child. `ChildProcess::start` takes the stdin of the
  child from the caller: serve gets the lifeline, and each CLI probe of
  `select.rs` gets `Stdio::null()`. It removes `MOKLY_CONNECT_CODE` and
  `MOKLY_ENDPOINT` from the environment of the child. It also owns the stderr
  of each child: a CLI probe gets none. `ChildProcess::wait` returns a
  `ChildExit`, with the exit status and the last error block of stderr.
  [`src/connect/serve/diagnostics.rs`](./src/connect/serve/diagnostics.rs)
  reads serve's stderr. It passes each line through the redactor, which holds
  the code and the link token in `connect`, to the command output. It reads to
  the end of the stream, also during a stop. It keeps the redacted text of the
  last error block, at most 64 KiB, cut between UTF-8 characters.
  [`src/connect/serve/report.rs`](./src/connect/serve/report.rs) defines
  `JsonReport`, which reads the stdout of serve with at most 1,024 bytes of a
  line in memory. It keeps the loopback address of the `listening` line and
  returns it at the `ready` line. It keeps a partial line in its own state, so
  a dropped `read_ready` future loses no bytes. It records a `ReportOutcome`:
  `NoState` before a known state line, `KnownState` after a `listening`,
  `ready`, or `stopped` line, and `Failed` after a `failed` line, which no
  later line changes. It drops each line over 1,024 bytes, LF included.
  `read_ready` writes the `too long to read` warning for such a line. `drain`
  reads the lines that remain after the exit, records their outcome, and
  writes no warning.
  [`src/connect/serve/supervisor.rs`](./src/connect/serve/supervisor.rs)
  defines `Supervisor`, which `connect` and `host` share. It starts serve
  again after each exit and gives each `ServeStatus` to its `publish`
  callback. `connect` puts that state on the `StatusBoard` of `mokly-link`,
  and `host` writes it as a `serve` line. `Stopped` follows an exit with
  status 0 and carries no message. `Failed` follows a failed exit or a failed
  launch, and only it carries the optional message. After a failed exit, the
  message is the error block of `ServeEvent::Exited`, so only a block that the
  report outcome allows. After a failed launch, the message is the reason of
  the `LaunchError`, which `Reporter::redact_input` redacts and escapes, cut at
  64 KiB on a UTF-8 boundary. The `launched` callback reports each start of
  serve, and the optional `restart` `Notify` ends the wait before the next
  start. The supervisor gives the host origin, a `HostOrigin` of
  `mokly-model`, to each start: the serialized `hostOrigin` of the exchange in
  `connect`, and the value of `--host-origin` in `host`.
- [`src/connect/branch.rs`](./src/connect/branch.rs) reads the `HEAD` file
  every 2 seconds and gives each branch change to its `publish` callback.
  `connect` puts the change on the status board, and `host` writes it as a
  `branch` line.
  [`src/connect/lines.rs`](./src/connect/lines.rs) defines `Output` and writes
  the redacted output lines and refusal errors. Its `Reporter` holds the
  output, the style, and the redactor with the code and the link token. The
  serve and runner supervisors, `JsonReport`, the warning layer, and each child
  process write their warnings and serve's stderr through it.
  `Reporter::write_warning` writes a warning of fixed words and input, and
  `Reporter::serve_stderr` returns the redacted line that it writes.
  `Reporter::redact_input` redacts one input and escapes its control
  characters. The launch reason of the supervisor and each serve stderr line
  use it.
  [`src/connect/stop.rs`](./src/connect/stop.rs) defines `Stop`, which
  `connect` and `host` share. Its `follow`
  turns the first stop signal into a stop request. A signal that arrives less
  than `SIGNAL_COPY_WINDOW` (one second) after the first is a copy of it, and
  `follow` ignores it. The first signal at or after that window forces the
  stop. `Stop::with_clock` gives the stop the clock of the signals. Then
  `Stop::request` records the time of the first request, and `follow` counts
  a request that comes before any signal as the first signal. `host` builds
  its stop in this way.
  [`src/connect/platform.rs`](./src/connect/platform.rs) maps the
  operating system to the exchange platform.

### Related Docs

- [CLI options and exit status](../../docs/guides/cli/options-and-exit-status.md),
  [serve](../../docs/guides/cli/serve.md), [build](../../docs/guides/cli/build.md),
  [publish](../../docs/guides/cli/publish.md),
  [login](../../docs/guides/cli/login.md), and
  [logout](../../docs/guides/cli/logout.md) guides.
- [Package contract](../../docs/protocol/mokly-package.md).
- [Program lookup](../../docs/protocol/mokly-program-lookup.md).
- [Terminal help](../../docs/protocol/mokly-terminal-help.md).
- [Terminal output](../../docs/protocol/mokly-terminal-output.md),
  [cache output](../../docs/protocol/mokly-terminal-cache.md), and
  [comparison steps](../../docs/protocol/mokly-terminal-steps.md).
- [Bundle cache entries](../../docs/protocol/mokly-base-cache.md#bundle-entries)
  and the [render store](../../docs/protocol/mokly-render-store.md).
- [Terminal errors](../../docs/protocol/mokly-terminal-errors.md) and the
  [agent skills installer](../../docs/protocol/mokly-skills-install.md).
- [On-demand Serve](../../docs/protocol/mokly-on-demand.md),
  [watch runtime](../../docs/protocol/mokly-watch-runtime.md), and the
  [serve host origin](../../docs/protocol/mokly-serve-host.md).
- [Base preparation](../../docs/protocol/mokly-base-preparation.md),
  [eager base preparation](../../docs/protocol/mokly-eager-base-preparation.md),
  [comparison serving](../../docs/protocol/mokly-comparison-serving.md), and
  [base and head capture](../../docs/protocol/mokly-comparison-capture.md).
- [Sidecar memory](../../docs/protocol/mokly-sidecar-memory.md) and
  [sidecar source root scheduling](../../docs/protocol/mokly-sidecar-root-scheduling.md).
- [Static build](../../docs/protocol/mokly-export.md) and
  [upload](../../docs/protocol/mokly-upload.md).
- [Mokly Connect](../../docs/protocol/mokly-connect.md), its
  [output](../../docs/protocol/mokly-connect-output.md), the
  [connect link](../../docs/protocol/mokly-connect-link.md), the
  [connect agents](../../docs/protocol/mokly-connect-agents.md), the
  [Mokly MCP server](../../docs/protocol/mokly-mcp.md), and its
  [pictures](../../docs/protocol/mokly-mcp-pictures.md).
- [Mokly local host](../../docs/protocol/mokly-local-host.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
