# Large Consumer Fixture

The generator makes HTML and React catalogues with the same entry paths,
viewports, colour schemes, component variants, slots, pages, flows,
Markdown documents, CSS imports, and images. React uses Firna.
HTML starts no sidecar. Defaults produce 1,620 routes and 5,850 documents.
Component parents have their own views as well as three saved variants.

Build the workspace before these opt-in commands. Select small dimensions on
a shared machine. Run one benchmark at a time.

```sh
npm run build
npm run fixture:large -- --variant html --areas 2 --screens 12 --rows 8 --root .context/large-html
npm run benchmark:large -- --root .context/large-html --scenario all --sidecars 2
npm run fixture:large -- --variant react --areas 2 --screens 12 --rows 8 --root .context/large-react
npm run benchmark:large -- --root .context/large-react --scenario build --sidecars 2
```

Generation requires an empty directory. Options and their defaults are
`--areas` (30), `--screens` (40, at least two), `--rows` (12), `--stylesheets`
(4, zero or more), and `--stylesheet-share` (0.5, from 0 to 1). Shared
stylesheets apply to the leading `ceil(screens * share)` screens in each area,
so a zero count or a zero share links none. Setup commits the source, then
adds one non-matching CSS rule to the first shared stylesheet. With
`--stylesheets 0`, setup adds no rule. Entries name the fixture's root
`notes.md` as a related document. It stays outside the `specs` root, so it is
not an entry. Generated output stays ignored.

`--toolchain workspace` is the default. It links the workspace dependencies
and records their lockfile. It measures no install time. `--toolchain install`
packs the CLI, viewer, and every native package, pins consumer dependencies,
and runs an isolated install. Only the host native package needs a built binary.
Other native archives carry their available metadata and remain optional.
Their platform selectors prevent installation on the host. Local overrides
keep all five targets in the consumer lockfile without registry publication.
Full isolated setup has a time budget and a sampled-RSS budget, which the
[Budgets section of the timings contract](../../../docs/protocol/mokly-timings.md#budgets)
defines. Product builds finish before the setup clock and RSS sampler start.
Workspace reuse has no isolated-setup budget. Setup writes its result and samples to `.context/setup.json`,
also when installation or a budget fails. A budget failure exits unsuccessfully
after preserving the complete fixture record. Setup time is separate from Serve.

The four scenarios are `build`, `serve`, `changes`, and `watch`. Use `all` to
select all four. Serve checks navigation search, real previews, both axes, live props, and a page.
Use `--scenario startup` for focused cold/warm startup acceptance. It keeps
those browser checks and the real base, but does not wait for Changes or review
availability. Its result omits those measurements. `all` keeps the four complete
scenarios; `serve` includes delivered Changes and available review.
Each `build` scenario runs a cold build followed by a warm build. Both the
command and programmatic calls record this pair. Serve, startup, and Changes
each use a new Serve process and browser context for both runs.
Before each cold run, the harness empties only the `renders` kind of the
announced Mokly cache after its earlier Mokly processes stop. Source,
dependency, and bundle caches stay in place. Each warm run keeps the completed
documents written by its cold run.
After a successful cold measurement, the harness ends its time and memory
measurements, then keeps Serve alive until Changes completes and its optional
writer reports no queued or active work. It uses the highest writer sequence,
so a late older state cannot end the wait. This wait also applies when focused
startup browsing returns before Changes. The separate `warmSeedPreparation`
records the completion, final writer state, and preparation cost. A legacy
process without store-state events still waits for Changes completion and
reports `not-observed`. This does not claim persistent reuse. The existing
300-second wait guard applies. The harness then stops cold Serve before the
warm restart. Writer drops remain possible under the product's cache rules.
Cold does not mean a flushed operating-system page cache.
If no earlier child in the same benchmark call announced the cache directory,
the harness starts an unmeasured Serve process to obtain that announcement.
It stops that process before the reset and before the measured clock starts.
This discovery does not wait for full Changes or complete dependency warming.
The report's `renderStorePreparation` records discovery and reset costs
separately from the measured results. Discovery logs, memory, and timing records
use `.context/{scenario}-cache-discovery` names. Each measured result records
its own child's announced cache directory. Build records it in `cacheDirectory`.
Serve prepares the pinned fixture
base from its sources. HTML reads Git sources. React acquires source and
dependency leases. The harness never resets a baseline output.
Serve reports delivered Changes readiness and review availability separately.
Changes verifies the browser's own event stream, delivered index, Changes
control, and advertised review. The unrelated CSS edit must list no Changes.
Its report includes each classification duration and the union of CSS analysis
intervals on that classification's core clock. These are observations.
Watch uses one Serve process. It edits one screen, one component, and one
stylesheet in turn. Each edit records the browser publication, changed frame,
ready index, Changes control, and available review. The browser clock starts
immediately before the driver requests the file write. This includes driver
dispatch. Publication and index timestamps come from the shell's own stream
and fetch responses. Frame and control times include browser assertion work.
Every edit restores its original bytes. The next edit waits for the restored
frame and Changes state. A failed run keeps completed edits in its report.
When Serve stops during a measurement, the harness closes that measurement's
browser context and waits for source restoration before it reports failure.
For ordinary development, reuse a generated configuration with
`npx mokly serve --config .context/large-html/mokly.config.json`.

The harness needs `ps`, Chrome (or `PLAYWRIGHT_CHANNEL`), and a Unix host.
It samples RSS every 50 ms. It reports the largest sum for the CLI shim, the
core, and the sidecar descendants, and the largest sum for the whole harness
tree, including the browser. These are samples, not exact operating system
high-water marks. Chrome runs with at most two renderer processes and without
GPU acceleration. `--memory-stop-kib` defaults to 1750000; use 0 to
disable it. React Serve needs a larger stop on a machine with more memory.
Do not raise the stop on a shared machine without sufficient capacity.
A safety stop records failure and keeps completed measurements and diagnostics.
Startup acceptance and the `build` scenario use an optimized release native
binary. When the selected scenarios include `build`, `serve`, or `startup`,
workspace mode first builds that binary and installs it in the host native
package. Isolated generation builds it before packing, outside setup timing.
An installed fixture verifies its recorded binary digest before those
scenarios. Each startup and build result records the release
profile, target, source, and digest.
The opt-in benchmark fails when cold or warm startup reaches the `usableMs`
budget of its variant in the
[timings contract](../../../docs/protocol/mokly-timings.md#budgets).

Sidecar deadlines use their normal contract unless `--sidecar-timeout-ms` is
set. Reports record this override, `MOKLY_SIDECAR_TIMEOUT_MS`, `NODE_OPTIONS`,
`GOMAXPROCS`, and `GOMEMLIMIT`. These values can change time and memory use.
Listening waits in the Serve scenarios stop after 300 seconds. Browser
operations allow 60 seconds. The watch scenario uses a 30-minute browser
liveness allowance for the full-size React catalogue. This allowance covers
initial rendering, delivered Changes, review fetches, and restoration. It is a
harness liveness guard, not an edit-to-reload budget or a product timeout.
Shutdown escalates to SIGKILL after 10 seconds.

By default, the `build` scenario fails when the build writes no output line
for 300 seconds. Each line on standard output or standard error restarts that
window. When the window expires, the harness stops the build and names the
liveness limit in the failure. When the stopped build leaves its
[output reservation](../../../docs/protocol/mokly-export-safety.md#output-ownership-and-confinement),
the failure also names the reservation path. Inspect the reservation and
remove it before the next build. The harness never removes it.

`generate` accepts variant, toolchain, and size flags. `benchmark` reads those
from the fixture record and rejects overrides. It accepts scenario, sidecar,
memory-stop, and sidecar-timeout flags. Each scenario prints a progress line.
Both commands warn if Git does not confirm that `--root` is ignored.
Each fixture's `.context/` holds its setup record, logs, timing records, and
`measurements.json`. See the [scale contract](../../../docs/protocol/mokly-timings.md#scale-fixture).

The benchmark keeps one cache home beside the generated fixture and reuses it
across calls. It sets the cache home only for the Mokly commands it starts.
Commands you run directly on the fixture use your normal cache home. On macOS
the benchmark sets `HOME` for its Mokly processes. Their package managers can
also use that home for configuration and caches. Remove the fixture and its
owned cache together after the benchmark stops:

```sh
node --import tsx scripts/large/cli.ts remove --root .context/large-html
```

Build reports include input-capture and recheck spans, retained private source
payload, per-root CSS preparation, and bracketing RSS samples. These are
observations, not acceptance budgets. Captured read totals exclude inner cache
hits and bundle copies. An unfinished span stays marked `incomplete`.
Programmatic build probes still run the cold and warm pair. Pass
`{ buildChanges: false }` to `benchmark` to isolate current-source preparation
from comparison work in both runs.
Set `buildDeadlineMs` to change the liveness window of each build. The report
records the chosen window. It changes no acceptance or memory budget.

### Key Code

- [`scripts/large/cli.ts`](../../../scripts/large/cli.ts) is the entry of
  `npm run fixture:large` and `npm run benchmark:large`, which reads the
  options and runs `generate`, `benchmark`, or `remove`.
- [`generate.ts`](./generate.ts) holds `generateLargeFixture`, which writes the
  HTML or React catalogue.
- [`dimensions.ts`](./dimensions.ts) holds `largeSize`, which checks the size
  options and supplies their defaults.
- [`scripts/large/setup.ts`](../../../scripts/large/setup.ts) holds
  `prepareFixture`, which generates, installs, and commits one fixture and
  records its setup.
- [`scripts/large/benchmark.ts`](../../../scripts/large/benchmark.ts) holds
  `benchmark`, which runs the selected scenarios on a prepared fixture.
- [`scripts/large/render_store.ts`](../../../scripts/large/render_store.ts)
  observes cache announcements and resets only the render kind before cold runs.
- [`scripts/large/render_store_seed.ts`](../../../scripts/large/render_store_seed.ts)
  keeps cold Serve alive after measurement until its warm seed is complete.
- [`scripts/large/setup_budget.ts`](../../../scripts/large/setup_budget.ts)
  and [`scripts/large/startup_budget.ts`](../../../scripts/large/startup_budget.ts)
  apply the setup and startup budgets.
- [`scripts/large/build_liveness.ts`](../../../scripts/large/build_liveness.ts)
  applies the liveness window of the `build` scenario and names the
  reservation that a stopped build leaves.
