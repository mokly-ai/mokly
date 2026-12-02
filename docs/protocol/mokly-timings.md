# Startup Diagnostics And Scale Fixtures

Status: Writer resumes do not emit the required store state record yet. The [writer resume state item](../../plans/follow-ups/render-store-resume-state-record.md) adds it. `build` and `publish` do not write `render.store` records yet, the 2 GiB render store bound is not in force yet, and the `build` scenario does not record a warm run yet. The [stage 1 render store milestone](../../plans/remote-render-cache.md#milestone-3-stage-1-the-render-store-in-build-and-publish) adds them. No command writes the `cache.*` spans yet. The [stage 2 cache exchange milestone](../../plans/remote-render-cache.md#milestone-5-stage-2-the-cache-exchange-in-mokly-publish) adds them.

## Opt-In Timings

`--debug-timings` is a common boolean CLI option for `serve` (including the
default command), `build`, and `publish`. It takes no value. Help and version
are immediate. Ordinary commands emit no timing output.

Enabled commands write JSON lines to stderr prefixed with `[mokly:timing] `.
Stdout, exit behaviour, output bytes, validation, and the order of work are
unchanged. The flag measures work; it does not skip checks or change caching.
It always selects the terminal reporter's plain mode, even when stdout is a
TTY or `MOKLY_OUTPUT=rich`, so spinner frames and rich diagnostics cannot
interleave with the JSON-lines contract.

Each record has `schemaVersion: 1`, a process-local `session`, `pid`, `role`,
`stage`, numeric `id`, optional `parentId`, and monotonic `elapsedMs` since
the session began. `event` is `start`, `end`, `counts`, or `state`. Span ends
add `durationMs` and `status` (`ok` or `error`). Counts carry named numeric
totals, and a `state` record carries the current state of the render store.
`role` is `core` for the Mokly binary and `sidecar` for a sidecar
process; the core forwards sidecar records on the same stderr stream
unchanged. The stage names and available counts are diagnostic details, not a
stable public API. No documents, props, file contents, environment values, or
error text are logged.

Parent spans include their children; never sum parent and child durations.
Parallel graph work overlaps, and asynchronous work may outlive its parent.
Process-local elapsed times cannot be compared across processes; use `role`
and `pid` to separate the core from each sidecar. A start without an end
identifies work still in progress or a terminated process. `ok` means a
phase returned successfully, not that optional Git evidence was available.
Serve classification succeeds when ready or unavailable state commits.
Replaced or failed publications keep error status. A `review.capture` span succeeds only after
its files are installed. Its Serve duration includes queue time.

## Core Spans

| Stage                                            | Measures                                                                                                                                                                      |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `config.load`                                    | configuration discovery, loading, and validation                                                                                                                              |
| `catalogue.discover`                             | the root walk, front matter and folder parsing, and path derivation                                                                                                           |
| `catalogue.bundle`                               | one core `bundle` request: the bundle cache lookup and restore, the sidecar's answer, and the bundle cache write; carries `cache`                                             |
| `catalogue.validate`                             | registry, relationship, link, marker, and stylesheet validation                                                                                                               |
| `graph.prepare`                                  | stylesheet inputs, render plans, and generation keys before document rendering                                                                                                |
| `render.document`                                | one composed document: substitution, slots, composition, link rewriting, and assembly; carries `viewport` and `scheme`                                                        |
| `render.fragment`                                | the wait for one sidecar render, or an HTML component render in the core                                                                                                      |
| `render.store.read`                              | one render store lookup after a render cache miss                                                                                                                             |
| `render.store.write`                             | one segment publication of the render store writer                                                                                                                            |
| `render.store.identity`                          | the read of the native build identity of the render store                                                                                                                     |
| `render.store.initialize`                        | the render store preparation on its writer: the native build identity and the index                                                                                           |
| `css.bundle`                                     | one stylesheet bundle on `lightningcss`; `css.postcss` nests inside it for the consumer module; carries `cache`                                                               |
| `index.build`, `detail.build`                    | the catalogue index and one entry detail                                                                                                                                      |
| `serve.ready`                                    | command start to the listening URL                                                                                                                                            |
| `serve.background`                               | the background pass over every view, with a `counts` record of `documents`, `fragments`, and `cacheHits`                                                                      |
| `watch.action`                                   | one watch action from debounce end to publication; carries `action`                                                                                                           |
| `changes.classify`                               | one Changes classification, in Serve and in `build`                                                                                                                           |
| `review.base-commit`                             | merge-base resolution and commit validation; a pinned commit reuses the result without another Git span                                                                       |
| `review.base-tree`                               | bounded base reads, extraction, dependencies, and rendering, or a reuse of the kept base; carries `action`, `prepare` or `reuse`                                              |
| `review.base-extraction`                         | the base source key, the cache lookup, and the extraction when no complete entry exists; carries `action`, `reuse` or `extract`                                               |
| `review.base-dependencies`                       | the dependency tier decision and, in the second tier, the bounded install; the end carries `tier`                                                                             |
| `review.compare-views`                           | the comparison loop; its `counts` record carries `views`, `admittedViews`, `unchanged`, `changed`, and `ignoredOnly`                                                          |
| `review.capture-side`                            | base validation and bounded capture or reuse; completed counts carry `views`, `uncapturedViews`, `retainedBytes`, and `encodedBytes`                                          |
| `review.resource-graph`                          | reference discovery and transitive traversal for one view or document side                                                                                                    |
| `review.css-analysis`                            | the parse, diff, match, and reduce pass for one changed stylesheet and one document pair, cache hits included                                                                 |
| `review.capture`                                 | one on-demand comparison generation, or the static comparison generation of `build`                                                                                           |
| `output.write`                                   | the static output transaction: `output.stage`, `output.install`, `output.rollback` after a failed install, `output.cleanup`                                                   |
| `output.fingerprint`, `output.input-digests`     | selected root capture and later inventoried source digests; carry `inputPaths` and `retainedBytes`                                                                            |
| `output.recheck`                                 | final selected membership, identity, and live digest verification; carries `inputPaths` and `retainedBytes`                                                                   |
| `output.input-read`                              | a static captured-tree read; carries `action` (`private` or `public`), `readBytes`, and `retainedBytes`                                                                       |
| `upload.plan`, `upload.blobs`, `upload.complete` | the exchange rounds of `publish`                                                                                                                                              |
| `cache.lookup`, `cache.fetch`, `cache.upload`    | the lookup and the fetch of one side, and the upload of new documents, in the [render cache exchange](./mokly-render-cache-exchange.md); carry key, document, and byte counts |

Static input counters on `output.*` stages are observations. Their
`retainedBytes` counts private source payload once per captured path.
It excludes map metadata and other byte owners.
Reads below a `css.bundle` span describe calls that reach the captured tree;
inner cache hits and bundle copies do not appear as captured reads.
A stylesheet that the stylesheet cache serves makes no `css.bundle` span. The
`cache` field of each `css.bundle` record names why the cache could not serve
the stylesheet: `no-record` when no record for its key exists, `evicted` when
the cache removed the record under its byte bound or the record exceeded that
bound, `stamp-mismatch` when an input of the record changed, and
`inconsistent-evidence` when the read evidence of the earlier bundle
disagreed, so its record stayed in its attempt.

`catalogue.bundle` records every core `bundle` request, also when a cache
serves it. So its `cache` field names the outcome of the request, and the
`cache` field of `css.bundle` names only why a cache missed. The values are:

- `memory`: the sidecar reused a compilation that the pool kept in memory.
- `hit`: the sidecar reused the compilation of the
  [bundle cache](./mokly-base-cache.md#bundle-entries).
- `no-record`: neither the pool nor the bundle cache kept a compilation of
  the request's settings.
- `stamp-mismatch`: the reuse check rejected the compilation that the pool or
  the bundle cache kept, or the pool ruled out its released recipe before the
  request.
- `version-mismatch`: the bundle cache entry has another format or Mokly
  version.
- `damaged`: the bundle cache entry is damaged or unreadable, or holds other
  settings.
- `unavailable`: the bundle cache directory is unusable, or another caller
  holds the entry lock, also while it works on another entry that shares it.

The sidecar compiled for every value except `memory` and `hit`. A reuse inside
the core sends no `bundle` request, so it makes no `catalogue.bundle` span.

`sidecar.operation` carries `event: "counts"`, `count: 1`, `operation`, and
`worker`, the sidecar PID. Operations are `esbuild`, `postcss-start`, and
`postcss-stop`. The worker emits each event at the actual operation boundary,
including failed compilations. Replay and evaluation-only reuse add no
`esbuild` count. These records contain no authored data.

`render.cache` carries `event: "counts"` once for each `serve.background`,
`changes.classify`, `review.capture-side`, `review.compare-views`, and
`output.write` span. It comes before that span's end record, also when the
span ends with `error`. Its `parentId` is that span, and `phase` names the
span's stage. Between the start and the end of the span, `hits` counts the
render cache lookups that either tier served. `restores` counts the lookups
that the compact tier served, so `hits` includes `restores`. `misses` counts
the lookups that no tier served. `restoreFailures` counts the compact
documents that failed to restore. Each failure also counts as a miss, and the
cache logs an error for it that holds no document data. `evictions` counts the
entries that left the cache. A move between the tiers is not an eviction. These
counts cover every cache operation of the process in that interval, including
nested spans and concurrent foreground work. `chargedBytes` and `entries` give
the charged bytes and the retained entries of both tiers at the end of the span.
Charged bytes are the cache's estimate under the
[runtime bound](./mokly-runtime.md#render-graph-and-cache), not measured
memory. The `cacheHits` count of `serve.background` counts only the
documents of that pass that came from either tier of the cache.
Decision: one counts record for each phase. Fields on each phase's own
counts record were rejected, because they would rename `cacheHits` and lose
the counts of a failed review phase.

In Serve, `build`, and `publish`, each change of the
[render store](./mokly-render-store.md) writes a `render.store` record with
`event: "state"` and no `parentId`: the preparation, each lookup, each admitted
or dropped offer, each writer batch, the resume of the writes, and the stop.
`sequence` orders these records. `hits` and `misses`
count the store lookups that did and did not serve a document, and `faults`
counts the rejected entries. `writes` and `bytes` count the documents and the
bytes that the writer published. `drops` counts the offered documents that the
store did not keep. `queued` and `active` give the keys that wait and the keys
of the active batch. The memory fields `memory_queue_peak`,
`memory_segment_peak`, `memory_export_peak`, `memory_codec_peak`,
`memory_known`, `memory_known_peak`, `queue_bookkeeping_charge`, and
`codec_charge_peak` follow the
[writer memory rule](./mokly-render-store.md#writes). The totals cover the
whole process. A stored read is a
render cache miss, so `render.cache` never counts it as a hit.
Decision: the render store writes its own state records. Store fields in
`render.cache` were rejected, because Serve's store writes run after the phases
that `render.cache` covers.

## Review Spans

[Review timing records](./mokly-review-timings.md) define the parent context,
the counts, the fields, and the status of each `review.*` span.

## Sidecar Spans

[Sidecar timing records](./mokly-sidecar-timings.md) define request spans,
process startup and retirement, replacement reasons, and parent ownership.

For aggregate stage time, take the union of each stage's
`[elapsedMs - durationMs, elapsedMs]` end-record intervals within one session.
For the scale fixture's CSS share of Changes time, divide the union of
`review.css-analysis` intervals by the `changes.classify` duration of the same
session, separately for cold and warm runs. Do not use whole startup time or
sums across sessions.

## Scale Fixture

The repository's large consumer is synthetic and opt-in. Its generator
produces an HTML variant and a React variant of the same catalogue: nested
folders, component entries with variants, repeated and nested component usage,
slots, both viewports and colour schemes, catalogue links, pages, use cases,
Markdown documents, imported CSS, and images, with configurable sizes. It is a
repeatable workload for locating scaling costs, not a claim of identical
production data or timings. The fixture provides a base commit so Changes
performs a real comparison, and the benchmark expects zero Changes.

The benchmark runs four scenarios on each variant, with the sidecar count held
constant and other heavy work idle:

1. `build`: command start to exit, and the peak resident size of the core
   and the sidecars, in a cold run with an empty render store and in a warm
   run that keeps the documents of the cold run.
2. `serve` startup: `usableMs`, command start to searchable navigation with
   real preview content in a browser, measured cold and then in a fresh
   server and browser context for an OS-warm restart; `changesReadyMs`
   waits for delivered Changes in Browse. "Cold" means application-cold,
   with no documents in the [render store](./mokly-render-store.md), not a
   flushed page cache. The warm restart keeps the documents that the cold run
   stored.
3. Changes: the `changes.classify` duration and the CSS share, cold and warm.
4. Watch: an edit to one screen, one component, and one stylesheet, each
   measured from the file write to the frame reload in the browser.

A scenario that waits for Changes fails when Changes is unavailable.
Unavailable Changes never counts as zero Changes. Resident sizes are sampled
observations, not exact operating system high-water marks. The
[large fixture README](../../tests/fixtures/large/README.md) describes the
generator, its options, the toolchain modes, the harness limits, and the
commands.

CI's small correctness fixtures have
[no machine-specific wall-clock assertion](./ci-test-timing.md).

## Budgets

| Budget                             | Rule                                                                                                                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usableMs`                         | under 5000 ms for HTML and under 15000 ms for React, cold and warm, on the acceptance build                                                                                              |
| full isolated fixture setup        | under 60000 ms                                                                                                                                                                           |
| isolated setup-family peak RSS     | under 1.5 GiB, including the setup harness and its descendants                                                                                                                           |
| sidecar deadlines and recycling    | the values of the [sidecar contract](./mokly-sidecar.md#cancellation-and-timeouts)                                                                                                       |
| base dependency preparation        | 120 seconds (120,000 ms) shared by version discovery and all selected installs; expiry uses the documented dependency fallback                                                           |
| comparison cache namespace         | 2 GiB (2,147,483,648 bytes) per repository and namespace, separately for extraction and dependency installs                                                                              |
| bundle cache namespace             | 512 MiB (536,870,912 bytes) per repository, complete and staged bundle data together                                                                                                     |
| render store namespace             | 2 GiB (2,147,483,648 bytes) per repository, complete and staged entries together, apart from the [entries that a `build` or `publish` holds](./mokly-render-store.md#bound-and-eviction) |
| render store writer                | 4 MiB (4,194,304 bytes) for the batch and the segment buffer of the [render store](./mokly-render-store.md#writes) writer                                                                |
| render cache bounds                | the byte bounds of the [runtime contract](./mokly-runtime.md#render-graph-and-cache)                                                                                                     |
| `build` time and peak memory       | recorded per variant, cold and warm, from scenario 1                                                                                                                                     |
| `changesReadyMs` and the CSS share | recorded per variant from scenarios 2 and 3                                                                                                                                              |
| watch edit-to-reload               | recorded per edit kind from scenario 4                                                                                                                                                   |

Startup acceptance uses an optimized release native binary. The harness
verifies that binary before timing and identifies its profile and digest in
the results. Build preparation is outside the startup measurement.
Decision: React startup keeps complete-catalogue readiness under its own
budget. Usable navigation before every entry is ready was not chosen because
it changes the readiness and validation order and needs pending entries and
delayed errors.

Isolated setup includes catalogue generation, package archives, dependency
installation, and Git setup. The product build is a prerequisite outside this
measurement. Setup records keep elapsed time, sampled peak RSS, and failures.
An observation at or above either setup budget fails isolated setup.

A row whose value is a recording rule rather than a number is measured and
reported, not enforced. The runtime enforces cache and dependency-preparation limits. The benchmark
enforces numeric acceptance thresholds and fails when one is exceeded. A startup observation
at or above its variant's budget produces a failed result with its measured
values and reason.
