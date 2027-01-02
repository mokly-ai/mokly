# mokly-sidecar

`mokly-sidecar` is the Rust client and process pool for Mokly's optional Node
render sidecar. Catalogue and render services depend on its `SidecarPool`
trait. `mokly-model` owns shared schemas. `mokly-platform` owns process trees.
The Node implementation lives in `@mokly/mokly`.

## Responsibilities

- Type each request, result, event, and source diagnostic.
- Bound UTF-8 NDJSON frames to 64 MiB of JSON bytes.
- Start Node lazily and require an exact-version hello.
- Queue requests fairly, spread independent calls, admit default growth by
  memory, and grant call claims.
- Enforce deadlines, retry, recycling, and bounded shutdown.
- Define the bundle store boundary and the outcomes of compiled recipes that
  outlive a process.

## What This Crate Does

`Client` consumes `dyn Transport` and `dyn Events`. It performs the exact-version
hello, forwards diagnostic events, and decodes each result for the pending
method. The pool completes hello before commands and replaces a worker after
a protocol failure.
Authoring diagnostics retain their codes and leave a healthy session usable.
Description preserves the order of data props and explicit controls, so the
core can carry author order into the read model.

`Pool` consumes `dyn WorkerFactory` and `dyn Clock`, and implements
`SidecarPool`. Constructing it starts no process. FIFO order per eligible slot
bounds active processes to `PoolOptions::size`. The CLI resolves
`--sidecars`, `MOKLY_SIDECARS`, and the core count. `PoolOptions` takes the
parsed `NonZeroUsize` and timeout override. An explicit count is exact. A
default pool always admits its first sidecar. It adds another only when
available memory holds the unused budgets of its sidecars, the budgets that
call claims hold, the new budget, and spare memory. Reserved slots stay through
recycling, failed-worker replacement, and root changes. Serve admits each call
with a claim on the same capacity, and a claim that starts no new slot ends
with its call. The
[memory contract](../../docs/protocol/mokly-sidecar-memory.md) owns these rules.

`Pool::new` keeps the supplied size exact. For a default size, the composition
root calls `Pool::with_memory_admission` with `dyn HostMemory`.
`PoolCapacity::capacity` reads the same prospective capacity that reserves new
slots, and it holds nothing. `PoolCapacity::try_claim` returns
`Err(Error::Cancelled)` when the pool has stopped, as a request to a stopped
pool does. It returns `Ok(None)` for a temporary shortage, when the live claims
fill the capacity. Otherwise it atomically holds a place for one call in a
`CallClaim` and returns `Ok(Some(claim))`.
`SidecarPool::request_claimed` runs a call with its claim. When that
call starts a new slot, it takes a held budget without a new memory check.
Dropping the `CallClaim` ends the claim.
`PoolCapacity::try_eager_claim` holds a claim for one eager base call of
Serve and reserves its slot in the same step. The slot is an idle slot that
is empty or in the call's base root, or a new slot within the slot limit, so
the call never takes the warm head worker or another head worker. It returns
`Ok(None)` at a capacity of one, while another eager reservation exists, when
the claims fill the capacity, for a call in the head root, and when it finds
no eligible slot. The call that holds the claim takes the reserved slot, and
dropping an unused claim returns it. Serve registers a weak wake through
`PoolCapacity::observe_admission` when it creates an eager handle. A
released claim or a returned slot then wakes its waiting admission. Without
eager preparation, Serve registers no such wake.

`WorkerFactory::spawn` returns `Spawned` or a `SpawnFailure`. The
`SpawnFailure::NotStarted` variant means that the factory created no child
process. The `SpawnFailure::Started` variant means that a failure came after
the child process started. Each variant holds the original `Error`, and
`into_error` returns it. The pool gives its caller the same error for both
variants.

In a default pool, admission counts the whole budget of a new slot until the
factory returns. When the factory returns `Spawned` or a `Started` failure, the
slot keeps its reservation, also when hello fails after that. When a call ends
before a process starts in its new slot, for example after `NotStarted`, the
pool frees that slot. A free slot is not a reservation. In a default pool, a
later start in it needs admission again. The pool also removes the PostCSS
context affinities of the slot, so a later call of that context can take
another slot. When the start used a held budget, the pool returns that budget
to the claim that held it, if that claim is still live.

`MemoryEstimate` combines `dyn HostProbe` and `dyn MemoryLimits`.
`SysinfoMemory` reads physical total minus used memory. On Linux,
`CgroupMemory` reads finite v1 or v2 controller limits through `dyn MemoryFiles`.

A full bundle result includes its compiled recipe. The pool retains these
recipes, CSS Modules maps, and resolved handle tables. A new process restores
old code without compiling changed sources. When the sidecar reuses a restored
compilation, it can send the short result of the
[restored reuse rules](../../docs/protocol/mokly-sidecar-recipes.md#restored-reuse).
`Client` rebuilds it into a full `results::Bundle` that shares the `Arc`
compilation and module graph of that restore. `Client` reaches them only
through `Weak` references, and each pool `bundle` request pins the recipes
that its sidecar can reuse until the request ends. So a short result adds no
recipe copy, and `Client` keeps no recipe alive.
Epoch-specific releases retain newer lifetimes with the same id. Releases
record state without waiting for a worker. An idle cleanup worker sends
disposal to each affected slot. Busy slots apply it before their next request.
Each worker keeps the request source root as its working directory for its
whole lifetime. A change of source root replaces the worker before replay.
Independent requests prefer an idle worker in the same source root, then an
unspawned slot, then the oldest idle slot. Among the idle workers of one root,
a call that names a generation prefers a worker that holds its current epoch
and each input that the call needs, then another worker with that epoch.
A `bundle` or `transformViteCss` call on the head root prefers the idle head
worker that compiled last, then older compilers, under the
[head bundle rank](../../docs/protocol/mokly-sidecar-root-scheduling.md#head-bundle-affinity).
A successful head bundle counts as a compile unless its reply is a reuse. A
new process starts without a compile. Ties and other
calls without a generation keep queue order. A call can use another available
slot while the worker that holds its generation is busy. The launch root is
the head root.
A base request takes the warm head worker only when no other slot is
available. That worker bundled the newest head generation, or rendered it last
after a successful render request. A warm-up replay does not move it. The pool
bound covers all roots.
Replacement drops the old root's affinities for that slot and emits one debug
event. PostCSS context affinity prevents duplicate workers. Each admission
path, the ordinary one and the eager one, binds the context of a call to its
slot when it selects the slot, so a later request of that context waits for
that slot, also while the slot still starts. The context is reserved until the
process answers a request that takes it, and then it is live until that process
ends or the caller releases the context. When a slot is lost, another slot can take its reserved contexts, and a
request of a live one fails. A busy affine
request does not block independent work on another available slot. Returning
slots recheck pending releases before becoming idle. `cancel_requests` kills
and waits for the exit of busy sidecars before `shutdown` drains idle sidecars. Scheduling,
the generation rank, and cleanup use one staleness rule: a missing bundle or a
missing or different epoch makes a loaded generation stale. The rank counts a
missing record as not loaded. Cleanup stops when a pass changes no state.

Serve, in `mokly-cli`, schedules one return pass after each Changes
publication and drives the pass from its own background worker. The pool owns
each step and the stop state. Each step takes one idle base worker while no
base request waits. It kills that worker, waits for its exit, then starts a head worker
through hello. A waiting request takes the slot at a safe point. While the
pass has candidates, a base request prefers an idle worker of its root that
already left the pass. The generation rank orders workers only inside that
group and the candidates. When a step cannot confirm an exit, only that slot
retires: its control stays registered, and the pool never reuses the slot. The
first failed exit wait also ends background return for the life of the pool. The
other slots keep serving requests and switch roots on demand. A call affine to
a retired PostCSS slot fails as unavailable at once. When no usable slot
remains, as in a one-slot pool, the pool stops. The
[source root scheduling contract](../../docs/protocol/mokly-sidecar-root-scheduling.md)
owns these rules.

Every planned end of a process, an idle release, a recycle, or a root switch,
runs through one step. The slot stays leased and the control stays registered
until the exit is confirmed, so a stop reaches the process at each moment. The
[planned end rules](../../docs/protocol/mokly-sidecar-lifecycle.md#planned-ends)
own the behaviour.

A confirmed exit includes the last kill of the process tree. A stopped pool
gives no process back to a request, but it keeps the control of each process
tree that did not end. So a later forced stop still reaches a process that a
call or an idle cleanup returned during the first stop, and a tree whose last
kill failed. A cancellation of busy work does not wait for these processes.

The pool keeps the last 30 successful render requests of the newest head
generation. Replays and failed stories stay out of the window.
`SidecarPool::record_served_render` also adds a request for a stored successful
render without a call, when its source root is the launch
repository and its generation is the newest head generation. An equal
store-origin request already in the window adds no copy, and normal renders
keep their order and their duplicates. The window and every warm-up share each
call through an `Arc`. After the return pass starts a head worker, the next
steps warm it up while no request waits and Serve holds no claim. The start of
a return pass also enrolls each existing head worker without a successful
render or replay of the newest generation's epoch, with one attempt for each
epoch. A warm-up sends the
missing `restoreGeneration`, `cssModules`, `describe`, and `bindings` calls,
then replays the recorded renders, one call at a time, and discards each
result. A failed story replay leaves the process available and the warm-up
continues. Only a replay that returns markup can prove the worker warm.
Each warm-up call sets `Request::quiet`, so the sidecar drops the
console and output writes of the code that the call runs, and its timing
records still appear. `Request::quiet` has no default, so each request builder
chooses it. A request takes the worker after the call in flight, and the warm-up
continues later. A newer head generation, a stop, a failed call, or another
loaded head generation ends it. A failed call keeps or replaces the worker as
a failed request does. The
[return warm-up contract](../../docs/protocol/mokly-sidecar-return-warmup.md)
owns these rules.

After the final release of a generation with captured reuse evidence, the
pool keeps its bundle settings, module graph, compiled code, input digests,
and directory lists in a bounded memory store. Captured evidence is complete
and carries no marker. The pool also keeps a Serve edit generation with a
toolchain identity whose evidence holds the `uncaptured` marker and no inputs
except the private folder files of the
[package folder reuse rules](../../docs/protocol/mokly-sidecar-folder-reuse.md).
The final release of an unmarked incomplete generation removes the older entry
with equal settings and keeps nothing. The
[compiled recipes contract](../../docs/protocol/mokly-sidecar-recipes.md)
owns the retention rule and the bound. Each entry costs the bytes of its
serialized `restoreGeneration` envelope, with its private seed id and
without the LF delimiter. `MAX_FRAME_BYTES` bounds the total. A use counter,
not a clock, orders eviction. Keeping or seeding an entry counts as a use.
For a `bundle` call with a PostCSS preparation, the pool records the context
on the slot after the slot cleanup. It then sends one `prepareContext` for each
module of the preparation to the same slot, in order, before the bundle cache
read and any seed. An error reply that leaves the process usable does not fail
the call.
Before a `bundle` call, the pool restores the stored entry with equal
settings under a private seed id. It first compares the entry with the newest
live generation of equal settings. For each source that the two record with
different digests, it reads the current digest once, until the first
difference. A current source that differs from the entry rules the entry out,
so the pool sends no seed. A missing or unreadable source rules nothing out.
The use counter and the `cache` outcome stay as for a sent seed, and the
[release rules](../../docs/protocol/mokly-sidecar-release.md) own this rule.
It then prepares the first live generation
with equal settings: a captured generation before a marked one, then the
highest epoch. The generation id breaks a tie. The `BundleCapture` of the
call admits each seed. A `Full` call takes only captured seeds, and a
`ServeEdit` call also takes marked ones. When the stored seed is marked and
the live seed is captured, the pool prepares the live seed first. An unmarked
incomplete generation never seeds a `bundle` call. After a captured live
seed, a `ServeEdit` call also prepares the newest admissible marked live
generation. Thus an older captured generation cannot hide the edit fallback
on another worker. Captured candidates still take priority in the sidecar's
reuse check.
Directory membership can change without a change of the content id. The
private seed id keeps a stored and a live recipe with the same content id
apart, so both reach the sidecar's `reuse` check. The `generation` of a bundle
result is the public content id, never a seed id. Cleanup disposes of the seed
when the slot returns from the bundle request. A reused recipe leaves the store
when it becomes live. Its next final release can keep it again. Only a `bundle`
call loads stored entries. A replay never loads one. A replay still restores
the live generation that a request names, also an incomplete one.
`shutdown`, `abort`, and `cancel_requests` clear the store. A late release
cannot refill a stopped pool. The memory store writes no file. It adds no
configuration, terminal output, operation event, or timing name.

`BundleStore` is the boundary of the bundle cache, which keeps compiled
recipes across processes. `load` returns a `ReadOutcome`. A hit holds the
`DurableRecipe`, the `RecordToken` of its publication, and the outcome of its
access-order maintenance. A miss names its reason. A rejection holds the entry
fault and the outcome of one attempt to remove the rejected entry. `save`
publishes a `DurableRecipe`, or returns `Unchanged` when the entry already
holds its compilation. A save that finds a damaged or unreadable entry still
writes, and it returns `WriteOutcome::EntryFault` with the bounded effects of
the fault and of the write. `with_entry_fault` builds that outcome in one
place, and a cancelled write stays `Cancelled`. `invalidate`
removes only the publication that a `RecordToken` names. Both return a
`WriteOutcome`. The `effects` method
of each outcome maps it once to its `Effects`: the `cache` value of the timing
record, at most one entry warning and one directory warning, and the
`StoreState`. `ReusableRecipe::new` accepts a compilation with captured reuse
evidence. It also accepts a Serve edit compilation with a toolchain identity
whose evidence holds the `uncaptured` marker, with `complete` and `durable`
false. Its inputs can hold only the file, absent, or link entries of its
private folder files. `DurableRecipe::new` accepts only a recipe
whose evidence is captured and durable, with no marker, so no store caller
can write or read a compilation without a stable capture.
`DurableRecipe::with_plan` keeps the optional `ResolutionPlan` of the
compilation beside the recipe, only when the plan and the evidence fit
`RECORD_BYTES` together.
`disk_seed_request` builds the `restoreGeneration` request of a stored
`DurableRecipe`. Live generations keep their `CompiledGeneration` for
explicit restoration. `mokly-compare` implements the store over the OS cache.
The
[bundle cache contract](../../docs/protocol/mokly-base-cache.md#bundle-entries)
owns the entry, fault, and lock rules.

`Pool::with_bundle_store` adds an optional `BundleStore` to the pool. It
starts no process and reads no file. A pool with a store sets
`Launch::capture_durability` for each worker that it starts, so `NodeFactory`
sends a `CaptureHint` in `hello`. Without a store, the sidecar records no
capture witnesses and proves no capture stable. When a `bundle` call has no
live or released seed that its capture admits, the pool loads the entry of
its settings from the bundle store, in both capture modes. On a hit, it
restores the entry with `disk_seed_request` under a private `disk:` seed id
before the request. The pool reads the store at most
once for each call, also when the call runs again after a crash or a timeout.
A failed restore invalidates that publication, and the result reports
`damaged`, or `unavailable` when that removal finds the store unusable. After
a successful `bundle` call, the pool uses the `reused` field of the reply to
set the `cache` field of the result, which never crosses the wire. A reuse
gives `hit` when the runtime key of the result equals the key of the disk
seed of the request. Otherwise, a reuse gives `memory`. A compile gives the
reason why the sidecar compiled. The operation events of a request never
decide its `cache` field. When the result holds the restored
stored compilation, the pool also adds the stored plan of that entry to the
result. A `Full` call then offers the served recipe, with the plan of the
result, to `save` when its reuse evidence is captured and durable. A
`ServeEdit` call offers nothing. The store decides whether to write it. The
pool keeps no record of earlier store calls, and it calls the store outside
its mutex. Without a store, the pool reads and writes no entry,
and a compile without a memory seed reports `unavailable`.

The core calls `SidecarPool::served_generation` with the id and the epoch of a
live generation when it serves that generation without a `bundle` call, but
only in the `Full` capture mode. The pool then offers the recipe of that
generation to `save` in the same way. It offers nothing after a stop or after
the release of that epoch. The method returns no error.

Bundle results include the digests of the bytes consumed by each module. An
optional evaluation digest isolates CSS Modules and resolved configuration
lifetimes. CSS source text belongs to stylesheet nodes. JavaScript bundle
identity includes its module edges, loader inputs, and evaluation digest.
PostCSS contexts have explicit source and resolution inputs and independent
disposal. A timeout or crash kills the process and retries once under the
[timeout rules](../../docs/protocol/mokly-sidecar-lifecycle.md). The internal
`fresh-worker-required` outcome uses the same replacement and retry path.
Vite sends it before reloading a changed setup or evaluating a generation
whose native dependency inputs conflict with those of the worker. Each compiler
sends it before a render beside a loader that a failed story left. The pool
restores live generations on demand. Debug builds also have
`Pool::with_test_render_deadline`, which replaces the
deadline of render calls for process tests of a hanging render. Release builds
do not compile it, so only the protocol defaults and `PoolOptions::timeout_ms`
apply there. Other transport failures replace the process without a fallback
render. A process recycles under the rules of the
[memory sampling contract](../../docs/protocol/mokly-sidecar-memory.md#sampling-and-recycling).
`Pool::with_recycling` selects the rules of a pool. The default,
`Recycling::RenderCountAndMemory`, recycles a process after 500 renders or
when its resident memory passes the bound. `Recycling::MemoryOnly` applies
only the memory bound. The CLI selects it for `build` and `publish`.
PostCSS timeout diagnostics include phase timings for child spawn,
configuration load, plugin construction, and the latest stylesheet run.

At each start, `NodeFactory` resolves `Launch.node` with
`mokly_platform::programs::resolve`, by the
[program lookup rule](../../docs/protocol/mokly-program-lookup.md). A relative
path with a folder part resolves against the current folder of the process,
not the source working directory. When no program is found, the sidecar is
unavailable.

`NodeFactory` uses the selected source working directory. It removes every
inherited variable whose name starts with `MOKLY_`, matched without case on
Windows, and `INIT_CWD`, `npm_package_json`, and `npm_config_local_prefix`.
Then it sets `PWD` to that directory and `MOKLY_POSTCSS_PHASES=1`.
`NodeFactory::with_heap_growth(true)` also sets
`MOKLY_HEAP_GROWTH_PERCENT=50`. The sidecar uses a fixed V8 heap growth factor
of 1.5 in place of V8's adaptive factor when Node supports the setting. V8
still applies its minimum step and adds young-generation capacity. Resident
memory still triggers recycling. The default leaves the value unset. Other
environment values are inherited, and PostCSS children inherit this environment.
`NodeFactory::with_installation` names the working repository. A process with
another source root then gets addresses in `NODE_OPTIONS` in place of the module
names, by the
[preload rules](../../docs/protocol/mokly-sidecar-preloads.md). When a name can
give a file of the repository or needs an address, `NodeFactory` runs
`dist/sidecar/preload-lookup.js` before the first process of a source root. It then
tries values of `NODE_OPTIONS` with `dist/sidecar/preload-trial.js` in that root: the
inherited value for the working tree, and for a base also values with the addresses,
which hold the options of the answer that load `dist/sidecar/base-preload.cjs` first.
When a name gives a file of the repository, `dist/sidecar/preload-record.cjs` tells
the loaded files in this trial. `NodeFactory` keeps the value and the files for the
root. Each run ends after at most 30 seconds. `SidecarPool::preloads` gives a
`PreloadKey` with the digest for the render keys, which is a digest of this run only
after an edit, and `PreloadKey::holds` tells whether the digest is still the one of the
root. `MOKLY_LATE_PRELOADS` asks a sidecar for the files that Node loads later. The source directory
uses `dunce::canonicalize` for Windows path compatibility. A missing source
directory names that directory in the unavailable result. It uses a persistent
launch thread for Linux parent-death signals. The Node watchdog observes
parent death and pipe closure outside the render thread. PostCSS children use
the same protection, including historical contexts. It uses
`dyn ProcessGroups` for whole-tree ownership, bounded pipe tasks for
transport, `dyn Wait` for monotonic deadlines, `dyn MemoryFactory` for a
per-worker `dyn ResidentMemory` monitor, and `dyn Diagnostics` for events and
standard error. It returns `SpawnFailure::NotStarted` for a failure before the
Node process exists. Examples are a missing sidecar entry or source directory,
and a Node executable that cannot start. It returns `SpawnFailure::Started`
when a later step fails, for example when it cannot take whole-tree ownership
or start a pipe task. Startup cleanup keeps tree ownership through direct-child
reaping. Unix cleanup stops descendants before reaping the direct child.
Windows retains the attached kill-on-close job until startup cleanup ends.
Cleanup errors go to tracing and preserve the startup error.
`NodeFactory::with_threads` injects `dyn PipeThreads` for pipe and completion
task creation. The default uses named host threads.
Shutdown wakes queued callers and sends shutdown to each
process. All processes share one grace deadline. Survivors are killed and
reaped. The [lifecycle contract](../../docs/protocol/mokly-sidecar-lifecycle.md)
owns stderr drainage at that deadline.

The worker and its `WorkerControl` share that monitor. Admission can read
current resident memory during a request without borrowing its session.
Exact pools and default pools at their slot ceiling take no admission samples.

`NodeFactory::with_timings` enables timing through hello and forwards complete
sidecar records through `Diagnostics::timing`. The default leaves timings off.
The [timing records contract](../../docs/protocol/mokly-sidecar-timings.md)
owns the spawn, replacement, and stop spans and their reasons. The CLI redacts
secrets and controls in forwarded timing lines. Records from the sidecar's
timing writer retain their original bytes.

Expected PostCSS errors carry typed configuration, plugin, or dependency data.
The core presents their catalogued code and text. Request diagnostics use
logical stylesheet paths and module-and-export render labels. PostCSS syntax
errors keep the logical source coordinate and reason. `abort` kills process
trees without the graceful deadline when the command receives a second signal.

Authenticated marker drafts retain their API payload and physical parent.
Collected styles retain their original CSS bytes. Collected style records carry
CSS and component owner paths. Optional typed rule records carry comparison
owners independently of the delivery owner grouping. Authored schemas remain
raw JSON until the core validates them. A definition's source path identifies
its helper module separately from the exporting module in its handle. PostCSS
dependencies keep their plugin names and optional directory globs. Separate
[PostCSS read evidence](./src/postcss_evidence.rs) carries raw whole-file and
byte-range witnesses, known module paths, absent module candidates, optional
opened-file identity, and an explicit incomplete coverage mark.

## Quick Start

The executable composition root assembles the pool. It passes the installed
`dist/sidecar.js` path, the source root, the Node value, and the binary
package version in `Launch`:

```rust
use std::num::NonZeroUsize;
use std::sync::Arc;

use mokly_platform::processes::SystemProcessGroups;
use mokly_sidecar::pool::{Pool, SidecarPool};
use mokly_sidecar::pool_options::{Launch, PoolOptions};
use mokly_sidecar::process_clock::SystemClock;
use mokly_sidecar::process_factory::NodeFactory;
use mokly_sidecar::process_memory::SystemMemory;
use mokly_sidecar::workers::Diagnostics;

fn sidecars(
    diagnostics: Arc<dyn Diagnostics>,
    launch: Launch,
    size: NonZeroUsize,
) -> Arc<dyn SidecarPool> {
    let clock = Arc::new(SystemClock::new());
    let factory = NodeFactory::new(
        Arc::new(SystemProcessGroups),
        clock.clone(),
        diagnostics,
        Arc::new(SystemMemory),
    );
    let options = PoolOptions {
        size,
        timeout_ms: None,
    };
    Arc::new(Pool::new(Arc::new(factory), clock, launch, options))
}
```

Direct native runs must set `MOKLY_NODE_EXECUTABLE` to the real Node binary
when `PATH` supplies a launcher. The
[memory sampling contract](../../docs/protocol/mokly-sidecar-memory.md)
explains why. Build the packages before the real-process tests:

```bash
npm run build
cargo test -p mokly-sidecar
```

## Development

```bash
cargo clippy -p mokly-sidecar --all-targets -- -D warnings
cargo xtask generate-types
```

`cargo xtask generate-types` writes one Node declaration module per wire type
under `packages/mokly/src/generated/sidecar/`.

Unit tests use `unimock` at process, pipe, clock, and reporter boundaries.
They verify frame limits, hello, deadlines, retry, recycling,
FIFO order, concurrency bounds, queue cancellation, and UTF-8 diagnostic lines.
Replay tests keep complete inputs for fresh workers, omit already loaded
inputs, and preserve binding updates across workers. Head bundle affinity
tests check that a head bundle takes the newest idle compiler, or the next
newest while that one is busy. Base bundles keep FIFO order. Memory reuse
neither creates nor raises a compile rank, and a disk hit creates none. After
a recycle, a root switch, or a reap, the new process has no rank. Planned end
tests hold the exit of an idle release, a recycle, and a root switch. They check
that a forced stop reaches the process, that no process starts in the slot, and
that an unconfirmed exit retires only that slot. Process tests stop a pool at
each step of an ending sidecar whose child process holds none of its pipes.
They check that a second interrupt leaves no process. A retired
compiler leaves the surviving compiler preferred. Generation affinity tests
check that a worker with every input that a call needs comes before other
holders and non-holders, with FIFO ties. Stale epochs and missing records
never win the rank. Calls without a generation keep FIFO order while no worker
has a compile, and context
affinity and the pass preference still come first. Parallel renders use every
available slot and start no process. Return warm-up tests check the order of
the preparation and the replays, the bound of 30 calls, the handover to a
waiting request, the pause for a claim, the quiet flag of warm-up calls, the
render count of replays, the warm head after replays, and each end of a
warm-up. Recipe store tests
check the seed choice, eviction by use order, the replacement of an entry
with equal settings, the exact envelope bound, and clearing on every stop.
They retain a selected live seed when its final lease ends during restoration.
Real-process recipe tests count esbuild operations. A revert after a
release skips esbuild, a changed input compiles, and a stored and a live
recipe with one content id both stay usable. Restored reply tests cover the
shared rebuild of short replies, origin lifetimes, protocol failures, full
reply decoding, and the request pins of the pool. The origin lifetime and seed pin tests release
or evict a live, loaded, released-recipe, Serve edit fallback, or disk seed
while the request that names it is busy, and the reply still resolves. The shutdown unit tests
control exit and drain independently through `WaitMock`. Command stderr tests
acknowledge all forwarded bytes before shutdown and check bounded pieces and
process reaping. Direct sidecar tests check graceful exit code 0 and the final
partial stderr tail without the core's grace timer. Real planned end tests use a
sidecar that ignores its shutdown, and check that a forced stop also ends its
child process. A real `NodeFactory` test
holds the final stderr piece until the drain wait starts, then checks EOF
delivery and completion with an injected `Wait`. Other real integration tests
spawn the built sidecar and render a component, screen, story, and page. The
`mock` feature exposes the public trait mocks to other crates.

### Key Code

- [`src/pool.rs`](./src/pool.rs) defines `SidecarPool`, the boundary that
  catalogue and render services call, with `served_generation` for a core
  reuse, `request_claimed` for a call that holds a `CallClaim`, and
  `record_served_render` for a store-served record, and
  `Pool`, its lazy bounded implementation, with
  `with_bundle_store`. Its `schedule_head_return` and `maintain_head_return`
  methods are the return pass boundary, and `ReturnWake` is the weak wake that
  Serve registers through `observe_head_return`.
- [`src/pool_idle.rs`](./src/pool_idle.rs) defines `Pool::release_idle`, which
  sends every idle process its shutdown, waits for all exits within one recycle
  grace period, and gives each slot back after its own exit.
- [`src/pool_retirement.rs`](./src/pool_retirement.rs) defines `Pool::retire`,
  which ends the process of a leased slot with a shutdown or a kill and waits
  for its exit. `Pool::confirm_exit` takes the control out of the registry only
  after a confirmed exit. Otherwise it adds the slot to the retired set and
  stops the pool when no slot is left. After a shutdown, it also reports the
  exit through `Worker::exit_unconfirmed`.
- [`src/process_control.rs`](./src/process_control.rs) defines `ProcessControl`,
  the stop handle of one process tree. Its `finish` waits for the exit and then
  sends the last kill of the tree, which ends each child process that the
  sidecar left. No signal follows that kill, also not from another thread. The
  drop kills only a tree that no `finish` ended.
- [`src/pool_leases.rs`](./src/pool_leases.rs) defines `Pool::acquire`, the
  root-aware FIFO queue of waiting requests. It protects the warm head worker
  from base requests, removes each taken slot from the return pass, and fails
  a call affine to a retired slot. A call with an eager claim takes its
  reserved slot first. [`src/pool_eager.rs`](./src/pool_eager.rs) reserves
  that slot in `Pool::eager_claim` and hands it over in `Pool::take_eager`.
  [`src/pool_affinity.rs`](./src/pool_affinity.rs) chooses the slot that a
  request takes, and its `bind_context` binds the context of a call to the
  selected slot for both `acquire` and `Pool::take_eager`. `Affinity::hold`
  says whether the context is reserved or live, and `State::free_reserved` is
  the one step that frees contexts on each path that loses a slot. Its pure rank
  orders the idle slots of one root by the generation state that a call needs.
  For a head `bundle` or `transformViteCss` call, it then prefers the newest
  `Slot::last_compilation`, the epoch that `Pool::execute` records after a
  head compile. Growth reuses a free slot before it adds a new one.
- [`src/pool_head.rs`](./src/pool_head.rs) defines `Head`, which holds the
  warm head worker, the candidates of the return pass, the
  `return_disabled` flag, and the warm-ups, and `Pool::record_head`, which
  records each successful head bundle and render request.
  `Pool::record_stored_render` checks the head root, the newest generation,
  and the render kind of a store-served record.
- [`src/pool_warmup.rs`](./src/pool_warmup.rs) defines
  `Pool::maintain_warmup`, which runs one warm-up step when no return step
  can run. [`src/pool_warmup_state.rs`](./src/pool_warmup_state.rs) defines
  `Warmups`: the recent window of shared calls with their store-origin flags,
  the pending warm-ups, and the render proofs and attempts of each slot and
  epoch. [`src/pool_render_equality.rs`](./src/pool_render_equality.rs)
  compares two render calls exactly, signed zero included, without
  serializing them.
- [`src/pool_return.rs`](./src/pool_return.rs) schedules a return pass and
  runs one step in `Pool::maintain_return`. The start of a pass enrolls the
  existing head workers that need a warm-up. `Pool::retire_return` ends a
  worker through `Pool::retire`. When the exit is not confirmed, it sets
  `return_disabled` and returns `Error::HeadReturnDisabled` with the original
  failure. Only the return pass
  caller receives that error.
  [`src/pool_return_spawn.rs`](./src/pool_return_spawn.rs) starts the head
  worker of a step through hello.
- [`src/pool_options.rs`](./src/pool_options.rs) defines `Launch` and
  `PoolOptions`, the launch settings and the pool size and deadline override.
  The pool sets `Launch::capture_durability` when it keeps a bundle store. It
  also defines `Recycling`, the recycle rules of a pool.
- [`src/pool_recycle.rs`](./src/pool_recycle.rs) defines
  `Pool::with_recycling` and the recycle check after each request. The check
  samples resident memory when a sample is due, and it recycles a process
  above the memory bound. With `Recycling::RenderCountAndMemory`, it also
  recycles a process after 500 renders. `Pool::render_limit` reads the
  configured count and returns `None` for memory-only recycling.
  The file also holds `replace`, which ends a process that a failure left
  unusable, for a request, a warm-up, and the idle cleanup alike.
- [`src/pool_admission.rs`](./src/pool_admission.rs) defines `PoolCapacity`,
  with the read-only `capacity`, the atomic `try_claim` and `try_eager_claim`,
  and `observe_admission`, and the shared slot reservation calculation.
  [`src/pool_claim.rs`](./src/pool_claim.rs) defines `CallClaim`, the call-scoped hold that ends on drop, and the held budgets
  that a claimed call takes when it starts a new slot.
- [`src/pool_start.rs`](./src/pool_start.rs) defines `StartLease`, which holds
  the admission of a new slot until a process starts in it. `Pool::acquire`
  creates a lease only when a call takes a new slot. The lease records the
  claim whose held budget the start used. `Pool::spawn` commits the lease when
  the factory returns `Spawned` or `SpawnFailure::Started`. When an
  uncommitted lease drops, it frees the slot and its reserved contexts. It also returns the held budget to that claim when
  the claim is still live.
- [`src/host_memory.rs`](./src/host_memory.rs) defines `HostMemory`,
  `MemoryEstimate`, and the injected host and process-limit boundaries.
  [`src/cgroup_memory.rs`](./src/cgroup_memory.rs) supplies the Linux limit adapter.
- [`src/pool_recipes.rs`](./src/pool_recipes.rs) defines `Recipes`, the
  bounded store of released compiled recipes with captured reuse evidence or
  the Serve edit marker. It seeds only a recipe that the call's capture admits.
- [`src/pool_releases.rs`](./src/pool_releases.rs) keeps the recipe of each
  final release in that store, and
  [`src/pool_preparation.rs`](./src/pool_preparation.rs) selects the memory
  seeds that each `bundle` call's capture admits, captured seeds first. It
  sends no stored seed that `rules_out` in
  [`src/source_digests.rs`](./src/source_digests.rs) rules out. That module also
  holds `SourceDigests`, the current source digest boundary, and its native
  `SystemSourceDigests`, which `Pool::with_source_digests` can replace. Its
  `Prerequisites` gives the inputs that each generation call needs, for
  replay and for the rank alike.
- [`src/pool_bundle_cache.rs`](./src/pool_bundle_cache.rs) seeds a `bundle`
  call from the bundle store, keeps the request-local provenance of its disk
  seed, sets the `cache` outcome of its result, and offers the served recipe
  of each `Full` call to the store. The provenance keeps the loaded recipe of
  a restored stored compilation, with its runtime key and plan. A result with
  that runtime key carries that plan. It reports `hit` when the reply says
  `reused`. `BundleAttempt` also holds the request pins of the
  live slot generations and the restored seeds. `install_live` and `install_released`
  pin each live or released seed before they restore it in the slot.
- [`src/bundle_store.rs`](./src/bundle_store.rs) defines `BundleStore` with
  `load`, `save`, and `invalidate`, its `ReadOutcome` and `WriteOutcome`, and
  `RecordToken`, the id of one publication.
- [`src/bundle_outcomes.rs`](./src/bundle_outcomes.rs) defines `Effects` and
  `StoreState`, the one exhaustive mapping of each store outcome to its timing
  value, its warnings, and the store state. `Effects::with_entry_fault` adds
  an entry fault to the effects of a write.
- [`src/reusable_recipe.rs`](./src/reusable_recipe.rs) defines
  `ReusableRecipe`, which admits captured reuse evidence or a marked Serve
  edit compilation with a toolchain identity, and
  `disk_seed_request`, the restore request of a stored `DurableRecipe`.
- [`src/durable_recipe.rs`](./src/durable_recipe.rs) defines `DurableRecipe`,
  the only recipe that the bundle store reads and writes. It admits a
  `ReusableRecipe` only when its reuse evidence is captured and durable, with
  no marker. Its `with_plan` keeps an optional plan beside it within the
  record bound.
- [`src/resolution_plan.rs`](./src/resolution_plan.rs) defines
  `ResolutionPlan`, the native import targets of one captured compile, and
  `PlannedImport`, one target. The plan lists each path once in its path
  table. Each `PlannedImport` gives its importer and its target as table
  positions, with its specifier, its import kind, and its side effects flag.
  `DirectoryCandidates` holds one recorded directory's table position and
  its sorted, unique lowercase ASCII names. The optional `candidates` field
  holds these sets. Its decode rejects an invalid table position, a repeated
  directory position, or names that violate this format.
  `RECORD_BYTES` is the 8 MiB bound of a plan record and of the records that
  the core keeps. `ResolutionPlan::record_bytes` admits a plan only with
  captured and durable evidence. `bounded_record_bytes` counts a serialized
  value within that bound without building it.
- [`src/capture_hint.rs`](./src/capture_hint.rs) defines `CaptureHint`, the
  private `hello` field that asks the sidecar for capture witnesses, and
  `CaptureVolume`. `CaptureHint::from_volumes` keeps at most 64 volumes from
  `mokly-platform` within 64 KiB.
- [`src/process_factory.rs`](./src/process_factory.rs) defines `NodeFactory`,
  the `WorkerFactory` that starts Node with whole-tree ownership. It sends the
  `CaptureHint` in `hello` when the launch asks for capture durability. Its
  `spawn` decides whether each failure is `SpawnFailure::NotStarted` or
  `SpawnFailure::Started`. It resolves `Launch.node` at each start.
  `NodeFactory::with_heap_growth` asks each sidecar to use a fixed V8 heap
  growth factor.
- [`src/process_threads.rs`](./src/process_threads.rs) defines the `PipeThreads`
  boundary and its `SystemPipeThreads` host implementation.
- [`src/process_environment.rs`](./src/process_environment.rs) holds the pure
  environment rule that `NodeFactory` applies to each sidecar command.
- [`src/node_options.rs`](./src/node_options.rs) holds the pure `NodeOptions`,
  which reads `NODE_OPTIONS` as Node does and puts addresses in the place of
  module names. [`src/base_preloads.rs`](./src/base_preloads.rs) runs the
  lookup of these addresses and chooses the value of a base process.
  [`src/preload_trial.rs`](./src/preload_trial.rs) runs the short processes and
  reads the files that a trial tells.
  [`src/preload_files.rs`](./src/preload_files.rs) sorts these files into the
  repository and its packages.
  [`src/preload_digest.rs`](./src/preload_digest.rs) keeps both for each source
  root and gives their digest.
- [`src/preload_key.rs`](./src/preload_key.rs) defines `PreloadKey`, the digest that
  the keys of a generation hold, and its injected `PreloadState`.
- [`src/workers.rs`](./src/workers.rs) defines the injected `WorkerFactory`,
  `Worker`, `Clock`, and `Diagnostics` traits. It also defines `SpawnFailure`,
  the factory error that says whether a child process started.
  `Diagnostics::emit` takes a `MessageText`: the sentences of the sidecar
  host are fixed parts, and the text of the child process is one input part.
  `Diagnostics::operation` receives each `Operation` of
  [`src/operations.rs`](./src/operations.rs): a catalogue esbuild call, a Vite
  compile, or a PostCSS worker start or stop.
  `Diagnostics::for_source_root` lets the caller route the diagnostic text of
  one source root. `NodeFactory` asks for it with the source root of each
  process that it starts. A routed reporter still forwards timing lines and
  operation counts at once.
- [`src/process_clock.rs`](./src/process_clock.rs) and
  [`src/process_memory.rs`](./src/process_memory.rs) define the host
  `SystemClock` and `SystemMemory` that the composition root injects.
- [`src/client.rs`](./src/client.rs) defines `Client`, which performs hello,
  forwards diagnostic events, and decodes each result. The private `Origins`
  of [`src/client_origins.rs`](./src/client_origins.rs) records whether a
  `bundle` result or a `restoreGeneration` request loaded each generation of
  its process. It rebuilds a short reply before `Client` records the returned
  id.
- [`src/bundle_reply.rs`](./src/bundle_reply.rs) defines `BundleReply`, a full
  `results::Bundle` or a short `RestoredBundle`. The private
  [`src/bundle_reply_decode.rs`](./src/bundle_reply_decode.rs) decodes either
  form in one typed pass.
- [`src/marked_frames.rs`](./src/marked_frames.rs) keeps the marked frames of the
  output of a sidecar, and sends all other text to the diagnostics. It lets the
  `hello` answer of a sidecar without marks through, for the version check.
- [`src/codec.rs`](./src/codec.rs) frames NDJSON messages within
  `MAX_FRAME_BYTES`. After each complete frame, its `Decoder` keeps at most
  16 KiB of buffer capacity.
- [`src/methods.rs`](./src/methods.rs), [`src/results.rs`](./src/results.rs),
  and [`src/wire.rs`](./src/wire.rs) define the request payloads, the result
  payloads, and the envelopes of the wire protocol. `StoryRender` carries
  the rendered fragment or the story's export ID, display name, and failure
  reason.
  `Describe::storybook_entries` supplies each loaded folder's normalized
  entries for published story IDs.
  `ModuleResolution.source_packages` carries the `sourcePackages` maps in
  layout order, typed in
  [`src/methods/source_packages.rs`](./src/methods/source_packages.rs).
  `Dependency.source` records how a file entered the PostCSS dependency
  inventory. `BundleRequest` flattens
  the persisted `Bundle` settings and adds the optional request-only
  `BundleCapture`, `Full` by default or `ServeEdit`, the optional
  request-only `plan` of a Serve edit, the optional request-only
  `preparation`, and the request-only `end_service` flag. A request with
  `end_service` asks the sidecar to end its idle esbuild service, as the
  [idle service end rules](../../docs/protocol/mokly-sidecar-kept-context.md#idle-service-end)
  say. The wire omits the flag when it is false, so a
  request without it keeps its bytes.
  [`src/postcss_preparation.rs`](./src/postcss_preparation.rs)
  defines that `PostcssPreparation`, which names one context and each distinct
  PostCSS module of the parts. It also defines `PrepareContext`, the params of
  `Call::PrepareContext`, which the pool builds for each module of a prepared
  `bundle` request. `Call::postcss_context` gives the PostCSS context of a
  `processCss` call, a `prepareContext` call, or a prepared `bundle` call.
  The pool uses that context for its slot affinity and its release.
  `results::Bundle` carries the optional `plan` beside `compiled`. Pool state,
  store calls, and restore requests take only the `Bundle` settings.
  [`src/pool_requests.rs`](./src/pool_requests.rs) assigns the returned
  bundle's new epoch and records whether the replying worker already
  described that generation. The epoch and description flag stay in Rust.
  `Bundle::vite` selects the Vite compile path. It is omitted when false, so
  the settings of an esbuild compile keep their bytes. A successful `Response`
  keeps its result as owned raw JSON until `decode_result` decodes the type of
  the pending request. A `bundle` result decodes as a `BundleReply`, and the
  restore origins of the `Client` resolve a short reply. A failed
  typed decode falls back once to a generic JSON tree.
  The private [`src/wire_decode.rs`](./src/wire_decode.rs)
  decodes each envelope field by field, with no generic JSON tree.
  The private [`src/draft_props.rs`](./src/draft_props.rs) decodes the
  tagged props of each `InstanceDraft` in one pass, with no generic tree, and
  fails each malformed value with the error text of the derived untagged
  decode.
  `results::Bundle` and the `RestoreGeneration` of
  [`src/compiled.rs`](./src/compiled.rs) hold the compilation and the module
  graph in an `Arc` each, and a compilation holds its `ReuseEvidence` in an
  `Arc`. Pool records, store offers, restore requests, and rebuilt short
  replies share them instead of copying them.
  `ReuseEvidence` can carry the `UncapturedEvidence` marker of a deliberate
  Serve edit omission. Its `captured`, `serve_edit`, and `reusable` methods
  decide which candidates a call admits. A Vite compilation keeps its
  `ViteRecipe` in `CompiledGeneration::vite`. The private
  [`src/vite_recipe.rs`](./src/vite_recipe.rs) defines it, and
  `compiled` re-exports it with its fetch types. The recipe holds the Vite
  version, the entry URL, and one `ViteModuleFetch` for each module fetch.
  Each `ViteFetchResult` is transformed code or an external module with its
  `ViteExternalType`. The recipe also keeps the Node built-ins of the side,
  the `storybook_setups` probes, and, for one graph, the declaring exports of
  its modules. Each probe gives the directory that a candidate Storybook
  folder selects, or `None` when the folder is absent. The `storybook_links`
  give each link on the way to such a directory. When the parts have
  several setups, its `folder_graphs` hold one `ViteFolderGraph` of
  [`src/vite_folder_graph.rs`](./src/vite_folder_graph.rs) for each setup.
  Its `folder` names the setup: the Storybook folder, or `./` and the base
  folder of an app setup, which `ViteFolderGraph::app_setup` forms and
  `ViteFolderGraph::app_setup_base` reads. The graph
  also holds its entry modules and stories files, the `ViteRendererState` of each
  renderer that it defers, by renderer module, its fetches, its declaring
  exports, its `ViteImportResolution` records, its module graph, its setup
  digest, and its metadata inputs. A renderer state is ready, or failed with
  its diagnostic. When it is ready, the fetches of the graph hold the renderer
  and its imports. Replay loads a ready renderer through the virtual entry
  when the graph needs it. A `ViteImportResolution`
  holds an importer, its written specifier, the module that the specifier
  selects, and the file of that module. A replay restores each graph from
  these fetches.
- [`src/bundle_params.rs`](./src/bundle_params.rs) defines `Bundle`, the
  settings of one bundle, which the generated types name `BundleParams`.
  `Bundle::parts` lists the parts of the configuration in configuration order,
  each a `BundlePart` with its optional renderer, its effective Storybook
  folder, and its base folder, and `Bundle::file_parts` gives each entry
  module and stories file its part. A stories file gets the preview of the
  Storybook folder of its part. Under the Vite adapter, each file compiles
  with the setup of its part, and its `ViteSetupInputs` carry the files of
  `rebuild` watch rules and the optional setup file. For the base,
  `ViteBaseEnv` also carries the working-tree root, index membership, and
  the pinned tree entries for dotenv selection.
- [`src/vite_env.rs`](./src/vite_env.rs) defines `ViteEnvInput`, the shared
  bundle and stylesheet record for a logical dotenv name, its consumed digest,
  and its physical read route.
- [`src/vite_css.rs`](./src/vite_css.rs) defines `TransformViteCss`, the
  params of a `transformViteCss` call: the side's `Bundle` settings without
  entries, the logical stylesheet path, and the selected physical file. Its
  `owner`, a `ViteCssOwner`, names the setup that transforms the stylesheet:
  the graph that imports it, as the `folder` of a `ViteFolderGraph` does, or
  the owner part of a stylesheet that no graph imports, by its position in the
  parts of the request. A stylesheet of the one graph of a single setup names
  no owner. Its result is `results::ViteCss`: the CSS, the class map of a
  CSS Module, and the digests of the inputs. Its `storybook_setups` holds each
  candidate Storybook folder with the directory that it selects, or `None`
  when the folder is absent. For a request that names a graph, it holds only
  the folder of that graph. Its `storybook_links` give the links on the way to
  these directories. The
  generated types name them `TransformViteCssParams` and `ViteCssResult`. The
  `imported_by` field, `ViteCssResult.importedBy` on the wire, maps each input
  that the stylesheet resolver resolved without a plugin report to the logical
  path of its direct importer. Its `import_links` give each path by which an
  import reached one of its inputs through a symbolic link. `ViteCssModuleMaps`
  holds the class maps and
  the named bindings of one graph, and the `folder_graphs` of `CssModules`
  install them for each folder.
- [`src/storybook.rs`](./src/storybook.rs) defines `ReadStorybookParams` and
  `ReadStorybookResult`, the params and the result of a `readStorybook` call,
  which reads the `stories` entries of one folder before discovery.
  `ReadStorybookResult` holds the normalized entries, the dependency
  directories, and the repository-relative read evidence. The evidence
  includes each whole-file digest and the absent and unreadable candidates.
  `ReadStorybookFailure` gives the same evidence with the reason of a failed read.
  `MainLoad` gives what one load of `main.*` read and changed. `MainFolders` names the
  folders in which a load finds the changes of its processes. Only a head request of a
  watched Serve has it.
  `PreviewSelection` keeps the selected candidate and absent candidates.
  `PreviewModule` gives the selected candidate's real file and graph name.
  `CompiledGeneration::storybook_previews` keeps one selection
  for each compiled folder, on the esbuild path and under the Vite adapter.
  `CompiledGeneration::root_modules` gives the graph name of each entry module,
  stories file, and renderer by its repository-relative path. With several
  folder graphs, `ViteFolderGraph::root_modules` gives the names of each graph.
  `CompiledGeneration::import_links` gives each path by which an import reaches
  its module through a symbolic link outside `node_modules`.
  [`src/request_timeout.rs`](./src/request_timeout.rs) gives
  `Call::timeout_ms`, the default deadline of each request.
- [`src/definitions.rs`](./src/definitions.rs) defines `Definitions`, the
  inventory that `describe` returns. It lists each included story, including
  the story that supplies the component parent.
- [`src/error.rs`](./src/error.rs) defines `Error`, the fail-closed error
  categories. [`src/error_text.rs`](./src/error_text.rs) gives `Error::text`
  as a `MessageText` of `mokly-model`: the crate tag and Mokly's words are
  fixed parts, and each value and the text of the child process are input
  parts. One Mokly phrase is an input part: `PostCSS context worker`, which
  the pool puts into the `String` field `part` of `Error::Unavailable` when
  a request waits for a retired context worker. `Display` prints the joined
  text. `Error::sentence` holds each sentence that an error and its runtime
  diagnostic share. `Error::Remote` carries the
  `FailedLookups` of [`src/failed_lookups.rs`](./src/failed_lookups.rs): the
  files whose change can repair the failed request. `Error::Postcss` carries
  the `PostcssRepairs` of that file, which add the folders that the plugins
  reported. No text names them.
- [`src/typescript.rs`](./src/typescript.rs) provides `generate`, which
  returns the Node declaration modules of the wire types.

### Related Docs

- [Sidecar contract](../../docs/protocol/mokly-sidecar.md).
- [Program lookup](../../docs/protocol/mokly-program-lookup.md).
- [Bundle cache entries](../../docs/protocol/mokly-base-cache.md#bundle-entries).
- [Compiled recipes and capture modes](../../docs/protocol/mokly-sidecar-recipes.md).
- [Serve edit plans](../../docs/protocol/mokly-sidecar-plans.md).
- [Cancellation and timeouts](../../docs/protocol/mokly-sidecar-lifecycle.md).
- [Memory admission and sampling](../../docs/protocol/mokly-sidecar-memory.md).
- [Timing records](../../docs/protocol/mokly-sidecar-timings.md).
- [PostCSS contexts and evidence](../../docs/protocol/mokly-sidecar-postcss.md).
- [Definition transport](../../docs/protocol/mokly-sidecar-definitions.md).
- [Render records](../../docs/protocol/mokly-sidecar-render-records.md) and
  [module sources](../../docs/protocol/mokly-sidecar-modules.md).
- [Source root scheduling](../../docs/protocol/mokly-sidecar-root-scheduling.md)
  and [eager admission](../../docs/protocol/mokly-eager-base-preparation.md#admission).
- [Rust core architecture](../../docs/architecture/rust-core.md).
