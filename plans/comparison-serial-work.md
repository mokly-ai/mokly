# Serial Work In Base Preparation And View Comparison

Status: Active. On branch `calummoore/conductive-serial-work-in-base-prepare-m8mn`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

`mokly build` and `mokly publish` with Changes prepare the base side after
the head capture, capture the base, and then compare every view. On the
Conductive pull request #709 catalogue, two of these phases leave CPU and
sidecars idle. The base preparation bundles the base stylesheet roots one
at a time. The view comparison bounds each side's uncaptured reads with a
permit that covers the whole read: the sidecar render, the composition in
the core, and the closure walk. While a worker composes or walks under the
permit, the sidecar of that side has no work. This plan removes both serial
parts. The output bytes and the warnings stay as on `main`, and the memory
stays within the bounds of the task: at most 2% more peak use on the mean of
the pairs, and at most 200 MiB less lowest `MemAvailable` in any pair.

The change does not cover the stylesheet cache thrash, the size of the
comparison capture, the render store, the render cache, or the skip of base
renders of unchanged views. The section "Not in this change" says why.

Contract owners:

- No protocol doc states the mechanics that this plan changes. The class-map
  preparation rule lives in the [render README](../crates/mokly-render/README.md).
  The side bound of uncaptured reads lives in the
  [compare README](../crates/mokly-compare/README.md). The pool's root rules
  live in the [sidecar README](../crates/mokly-sidecar/README.md) and the
  [root scheduling page](../docs/protocol/mokly-sidecar-root-scheduling.md).
- The output, warning, and timing contracts stay in force:
  [base and head capture](../docs/protocol/mokly-comparison-capture.md),
  [startup diagnostics](../docs/protocol/mokly-timings.md), and
  [review timings](../docs/protocol/mokly-review-timings.md).

## Measured split

Evidence: `.context/serial-work/split.md` and `.context/serial-work/e2b-batch-one.md`.

- On E2B `mokly-build-v11`, `main` spent 25.7 to 36.7 s in the base prepare
  at about 40% CPU, and 93.8 to 148.9 s in compare views at about 72% CPU,
  of 352 to 547 s in total.
- Base prepare: the base `catalogue.validate` compiles its stylesheet roots
  on one thread, 412 roots in 11.6 s of wall time on the faster host. The
  head compiles its 632 roots on four threads in 4.9 s.
- Compare views: the render workers wait 42% of their time for sidecar
  answers and 29% for side permits. The sidecars render 1.55 views at once
  on average, of a capacity of four.
- Prototype pairs on the faster host: the side-permit change alone made the
  build 8.7 and 38.1 s shorter. With parallel base roots too, it was 30.2 s
  shorter, and the base prepare went from 25.3 to 19.0 s.
- The lowest `MemAvailable` of every run came at the end of the page writes,
  after the comparison.

## Causes

1. The parallel class-map path of `CachedStylesheets::class_maps` runs only
   when both stylesheet stores are empty and no head store is live. A base
   attempt always borrows the head store, so it always compiles serially,
   also when the head store holds no record for any of its roots.
2. `SideReadLimit` gives each side half of the capture capacity, at least
   one permit. A worker takes the permit for each whole document read and
   each closure read. The permit keeps each side's sidecars on their own
   source root, but it also covers core work that needs no sidecar.

## Not in this change

- The comparison capture keeps each side within 256 MiB, under the decisions
  of [base and head capture](../docs/protocol/mokly-comparison-capture.md). A
  larger capture would break the memory bounds of the task.
- The render store and the render cache belong to another workspace's work.
- The skip of base renders of views with equal document keys on both sides
  is another workspace's research, and its substitution waits for the user.
- The stylesheet cache keeps at most 64 MiB of records and removes every
  record when one does not fit. A Conductive record is charged about 760 KB,
  so 5,449 of 6,711 stylesheet bundles are misses after an eviction, about
  186 s of CPU, most of it in the two captures. A 1 GiB bound removed 90% of
  those bundles, but the core used about 290 MB more, the sidecar pool
  admitted fewer sidecars, and compare views became slower. Keeping the
  first records instead of a full wipe removed only 14% of the bundles. A
  memory-neutral fix needs a new record design. The follow-up item
  `plans/follow-ups/stylesheet-cache-thrash.md` records it.
- The base validation, the base graph, and the dependency selection need the
  head dependency evidence, which is complete only after the head capture.
  Only the pin, the base sources, the extraction, and the discovery, about
  5 s, could run during the head capture, and the
  [eager preparation contract](../docs/protocol/mokly-eager-base-preparation.md)
  says that `build` and `publish` prepare no base early.
- The base CSS import reads start two Git processes for each imported file,
  as `plans/follow-ups/css-base-imports-read-one-at-a-time.md` records. This
  branch does not measure that cost on Conductive. The parallel base roots
  of Milestone 2 run those reads on four threads.

## Decisions

On 2026-12-03 the performance orchestrator, for Cal, decided all three
items: H, F, and J. The options check of 2026-12-03, a fresh read-only Claude
Opus agent, added the options E, F, G, and H, and the risks below. Its report is in
`.context/serial-work/options-check.md`. The letters are the letters of that
check. Each item holds one root question.

### 1. Base stylesheet roots compile one at a time

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-render/src/stylesheet_class_maps.rs:31`, `crates/mokly-render/src/bundle.rs:249`.
- **Terms:**
  - **Class maps:** the CSS module class names of every stylesheet root, which `catalogue.validate` compiles before it describes the JavaScript modules.
  - **Head store:** the stylesheet store of the head runtime, which a base attempt reads, so that a base root with equal inputs reuses the head record.
  - **`RenderWorkers::stylesheets`:** the ordered parallel bundle pass of `crates/mokly-graph/src/workers.rs`. It returns the bundles in root order and the first failure in root order. Base graph preparation already uses it.
- **Background:** The head side compiles its class maps in parallel chunks, because its stores are empty. The batch skips every attempt with a live head store, so a base attempt compiles its class maps serially. Commit `8ce9a1ee8` kept base-borrowed roots serial on purpose, so that the retained stylesheet set and every published byte stayed the same. Base graph preparation then compiles almost as many roots, 628 against 630 on #709, through `RenderWorkers::stylesheets`, in completion order.
- **Problem:** In `build` and `publish`, the base class maps use one thread while three render workers idle, 11.6 s on the faster E2B host.
- **Impact if no action:** Each Conductive PR build keeps about 7 s of serial base work on the faster host, about 10 s on the slow host.
- **Root question:** How can a base attempt of `build` and `publish` compile its class-map roots in parallel, with the same output bytes and the same Serve behaviour?
- **Options:**
  - **I.** Change nothing. The comparison change of item 2 alone gave 2.5% and 10.2% shorter builds in two pairs. Effort: Small.
  - **E.** Remove only the live-head condition of the batch. Every base root then compiles in the batch and ignores the head store. Head-held roots compile again, up to about 230 on #709, and a small catalogue whose head store keeps every record loses its reuse. The `css.bundle` spans then say `no-record` while a head record exists, so `docs/protocol/mokly-timings.md` must change. Serve base attempts move to the batch. The prototype measured this mechanism: the base prepare took 19.0 s against 26.1 s. Effort: Small.
  - **A.** In the batch, a root without a record in the local, shared, or head store compiles ahead with buffered usage. Every other root takes the serial path at its turn. Records, observations, maps, and errors follow root order. It must release the shared-store guard, mark only the first root of a key as cold, read the miss reason at the classification, and check again for a record at each turn. Serve base attempts and Serve re-describes with filled stores move to the batch too. PostCSS roots stay serial. Effort: Medium.
  - **H.** A base attempt sends its class-map roots through `RenderWorkers::stylesheets`, as base graph preparation does. Its worker keeps only the class map of each root, not the whole bundle. The maps merge in root order, and the first failure in root order returns. Records, observations, and dependency usage follow completion order, as in base graph preparation. Serve wraps its base workers in `SerialStylesheets`, so Serve stays serial. PostCSS roots and head-record lookups also run in parallel. Effort: Medium.
- **Left out:** Fewer class-map compilations, for example of the CSS Module files only. It changes which reads validation makes and when a broken stylesheet fails.
- **Wider fix:** H. It puts the base class maps on the one ordered parallel bundle pass that base preparation already uses, so no second batch logic needs the head rules.
- **Previous examples:** Commit `8ce9a1ee8` added the cold batch for the head startup and kept base-borrowed roots serial.
- **Recommendation:** H, in place of A, which the first draft recommended as part of a combined option. H reuses a tested parallel path, keeps Serve unchanged, keeps the head-record reuse and the miss reasons, and needs none of the guard and key work of A. The options check also recommended H.
- **Action:** ask the user, because the orchestrator asked to approve the planned change before product code.
- **Decision:** H, on 2026-12-03, by the performance orchestrator, for Cal. Reason given: H reuses the tested ordered parallel pass, keeps Serve serial, and keeps the head-record reuse and the miss reasons.
- **Decision changed:** on 2026-12-03, by the performance orchestrator, for Cal, after finding 5 of review round 2: a base attempt with a PostCSS context keeps serial class-map preparation in root order, and plain CSS keeps the ordered parallel pass. Reason given: it restores the order of `main` where an order-dependent plugin can change the results, and the Conductive path does not change. The rest of H stays. Milestone 6 implements the change.

### 2. Side permits leave the comparison's sidecars idle

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-compare/src/comparison_read_limit.rs:31`, `crates/mokly-compare/src/comparison_preparation.rs:210`, `crates/mokly-sidecar/src/pool_exchange.rs:60`.
- **Terms:**
  - **Side permit:** a slot of `SideReadLimit`. A comparison worker holds one for each uncaptured document read and closure read of one side. Each side has half of the capture capacity, at least one.
  - **Source root:** the directory that one sidecar serves: the base checkout or the working tree. A full pool can restart an idle sidecar of the other root, which costs a start, a describe, and a bundle.
  - **Capture capacity:** the smaller of the worker count and the memory-permitted sidecar capacity, read once when the comparison starts.
- **Background:** Build and publish prepare uncaptured views on the render workers. A side permit covers a whole read: the sidecar render, the composition in the core, and the closure walk. It keeps each side's sidecars on their own source root. The composition is 63% of the worker CPU, and the closure walks 5%.
- **Problem:** While a worker composes or walks under the permit, the sidecar of that side has no work. The sidecars render 1.55 views at once on average, of a capacity of four.
- **Impact if no action:** Compare views stays 20 to 25 s longer on the faster host, about 31 to 39 s on the slow host.
- **Root question:** How can the comparison keep each side's sidecars busy, while each source root has at most half of the capture capacity of calls at once?
- **Options:**
  - **B.** A gate held only around sidecar calls. The comparison installs the gate of a side on its worker thread around each uncaptured read, in place of the permit. `Pool::request_call` takes the gate before it takes a process and releases it after the call. Composition and closure walks run outside it. A call that runs on another thread than the scope loses the bound. Effort: Medium.
  - **F.** A root bound in the pool. While `build` or `publish` compares views, a wrapper of the comparison in `crates/mokly-cli` installs a bound of half the capture capacity, at least one, for each source root. `Pool::request_call` counts each call by the source root that the call names, and waits before it takes a process. The side permits go away. Serve installs no bound. It needs a pool method that `ScheduledPool` forwards. Effort: Medium.
  - **G.** B, and a common limit of twice the side limit on the uncaptured reads of both sides. On a host with a capture capacity equal to the worker count, it changes nothing. Where memory admission gives a lower capacity, it keeps the concurrent compositions at the `main` number, and it gives up most of the gain there. Effort: Medium.
- **Left out:**
  - Change nothing. Alone with item 1, the build saves about 2%, which fails the goal of 5%.
  - Closure walks without a permit, alone. A closure read renders its document again when the render cache misses it, so its sidecar calls then have no bound, and a full pool can switch a sidecar to the other root.
  - A side bound of the whole capacity. It causes the same root switches.
  - A split of the capacity that follows demand. It needs a time-based hysteresis, and the task forbids a new timeout.
  - Separate render and composition calls in the graph. They change `RenderGeneration` and the session render path, beside the render store and cache of another workspace.
- **Wider fix:** F. It bounds each call by the root that the call names, so the bound holds whatever thread makes the call.
- **Previous examples:** The output window of [base and head capture](../docs/protocol/mokly-comparison-capture.md) reads views through a window, and the sidecar capacity, not a read permit, limits how many render at once.
- **Recommendation:** F, in place of B, which the first draft recommended as part of a combined option. F gives the measured gain of the B prototype, bounds the calls where the pool chooses processes, and removes the permit logic from the comparison. The options check recommended G and named F as the option that best protects the codebase. On the E2B template G equals B, and where memory admission lowers the capacity, a common read limit can hold both places with reads of one side while the other sidecar idles.
- **Action:** ask the user, because the orchestrator asked to approve the planned change before product code.
- **Decision:** F, without the common read limit of G, on 2026-12-03, by the performance orchestrator, for Cal. Reason given: the bound sits where the pool chooses a process, so a call on any thread counts, and the permit logic leaves the comparison. Where memory lowers the capture capacity, F lets more compositions run at once than `main`, but those are small and core-side, and the sidecar calls, which hold the large memory, stay bounded for each source root. A common read limit could fill both places with reads of one side while the other sidecar idles.

### 3. Base preparation cannot overlap the head capture

- **Severity:** Low. **Effort:** Small.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-compare/src/base_classification.rs:116`, `crates/mokly-cli/src/changes_base.rs:105`.
- **Terms:**
  - **Head dependency evidence:** the set of dependency directories that the head used. The base dependency selection needs it.
- **Background:** `build` and `publish` start the base preparation after the head capture. The [eager preparation contract](../docs/protocol/mokly-eager-base-preparation.md) lets only Serve start base work early, and it holds the dependency selection, the base validation, and the base graph until the head evidence is complete.
- **Problem:** The base pin, sources, extraction, and discovery, about 5 s, wait for the head capture, although they need no head evidence.
- **Impact if no action:** Each build keeps about 5 s of base work after the head capture.
- **Root question:** Should `build` and `publish` start the base work that needs no head evidence during the head capture?
- **Options:**
  - **J.** Change nothing in this branch. Effort: Small.
  - **D.** Start the pin, the sources, the extraction, and the discovery of the base during the head capture, and hold the rest for the head evidence. It changes the eager preparation contract for `build` and `publish`, and it competes with the CPU-bound head capture. Expected gain about 4 s. Effort: Large.
- **Left out:** Start the base validation during the head capture too. Its dependency selection needs the head evidence, so a tier, a warning, or an install could change.
- **Wider fix:** None. No class of problem repeats here.
- **Previous examples:** The Serve eager preparation of `docs/protocol/mokly-eager-base-preparation.md`.
- **Recommendation:** J. The gain is small beside its contract change, and items 1 and 2 meet the goal.
- **Action:** ask the user, because the orchestrator asked whether the base preparation can overlap the head capture.
- **Decision:** J, on 2026-12-03, by the performance orchestrator, for Cal. Reason given: a gain of about 4 s does not justify a contract change on a CPU-bound phase.

## Risks from the options check

- H: records, observations, and dependency usage of the base class maps
  follow completion order. Base graph preparation already does so. After a
  failure, roots that already started keep their usage and records, and the
  failed base preparation then drops its runtime.
- F and B: no deadlock, because a call takes the bound before it takes a
  process and releases it after the call, and no wait inside a call runs
  another comparison task. A call that fails or panics must release the
  bound.
- F and B: `main` composes at most twice the side limit at once, and these
  options compose up to the worker count. With a capture capacity of four,
  as on the E2B template, the peak stays the same.
- The prototype measured E for item 1 and B, which gated only the fragment
  renders through a thread scope, for item 2. The gains of H and F rest on
  the same mechanisms.
- The prototype runs used `--debug-timings`. The goal uses untimed builds,
  so Milestone 4 checks untimed pairs.

## Design calls

- 2026-12-03, my call: the bound of item 2 stays in the crate READMEs, as the
  side bound does today, and no protocol doc gains it. The root scheduling
  page is at its 250-line cap.

## Milestone 1: Documentation

Depends on: none

The recommended options change no protocol requirement. The crate READMEs
change in the milestone that changes their code.

- [x] Confirm that no protocol doc names the side bound or the class-map
      path. Record the search in `.context/serial-work/doc-search.txt`.

## Milestone 2: Base class maps on the render workers

Depends on: 1

This milestone implements decision 1, option H.

- [x] Write the red test first: a base attempt bundles its class-map roots
      through `RenderWorkers::stylesheets`, merges the maps in root order,
      and returns the first failure in root order.
- [x] Route the class maps of a base attempt through the runtime's
      `RenderWorkers::stylesheets`, with a worker that keeps only the class
      map of each root. Keep the head path and Serve unchanged.
- [x] Keep each class-map test of `crates/mokly-render/src/_tests_/class_maps`
      that still applies, and record each changed scenario.
- [x] Update the class-map paragraph of `crates/mokly-render/README.md`.
- [x] Run `cargo nextest run -p mokly-render`.

## Milestone 3: Root bound in the pool

Depends on: 1

This milestone implements decision 2, option F, without a common read
limit.

- [x] Write the red tests first: the pool admits at most the bound of calls
      for each source root, a waiting call continues after a release, a stop
      wakes it, and the bound ends with its guard.
- [x] Add the bound to `SidecarPool` and `Pool::request_call`, and forward
      it in `ScheduledPool`.
- [x] Install the bound around `compare_prepared` for `build` and `publish`,
      with half of the capture capacity, at least one.
- [x] Remove `SideReadLimit` and its permits from `crates/mokly-compare`.
      Move the side-bound and release cases of
      `uncaptured_reads_share_half_the_capture_capacity_per_side` and
      `comparison_read_limit_tests.rs` to the pool and the wrapper.
- [x] Update `crates/mokly-compare/README.md`, `crates/mokly-sidecar/README.md`,
      and `crates/mokly-cli/README.md` where they name the side bound.
- [x] Run `cargo nextest run -p mokly-sidecar -p mokly-compare -p mokly-cli`.

## Milestone 4: Proof

Depends on: 2, 3, 6

- [x] Byte comparison against `main` of the full Conductive #709 output, its
      stdout, and its warnings. Save the result under `.context/serial-work/`.
- [x] Byte comparison against `main` of the `examples/basic` output.
- [x] Untimed interleaved E2B pairs against `main`: the whole build, the
      peak memory use, and the lowest `MemAvailable`. One timed pair gives
      the phase split. Save them under `.context/serial-work/`.

Evidence: `.context/serial-work/official-check-8f2c3ae51.md` (the time misses the 5% bar by 0.13 point; Cal decides), `example-final/`, `e2b-batch-one.md`, and `e2b-batch-two.md`.

## Milestone 6: PostCSS base class maps keep root order

Depends on: 2

This milestone implements the change of decision 1 of 2026-12-03.

- [x] Write the red test first: a base attempt with a PostCSS context
      compiles its class-map roots in root order on the caller, so that an
      order-dependent plugin double gives the maps of root order, also when
      the render workers would finish in another order.
- [x] Keep base class-map preparation serial in root order when the attempt
      has a PostCSS context, and keep the ordered parallel pass for plain
      CSS. No base compiler reaches `ClassMapCompiler::class_maps`.
- [x] Update the class-map paragraph of `crates/mokly-render/README.md`.
- [x] Update the follow-up items that cite the base class-map pass, and
      delete `plans/follow-ups/base-class-maps-postcss-order.md`, whose
      finding this milestone fixes.
- [x] Run `cargo nextest run -p mokly-render`.

## Milestone 5: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests, `cargo xtask check --suite repository`, and
      `cargo xtask check`.
- [x] Commit with Conventional Commits and push the branch. Send the SHA to
      the orchestrator.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and design
      calls with dates, a plan permalink, the added follow-up items, and the
      merge notes of `.context/serial-work/merge-e7631becf/justification.md`.

Evidence: `.context/serial-work/gate-final.md` (the workload image builds of `cloud-infrastructure` could not run on the workspace computer and are left to CI) and the review folder of the branch.
