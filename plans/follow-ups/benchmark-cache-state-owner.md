# Benchmark scenarios lack one cache state owner

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from round 2 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, stage 1 of the remote render cache:
  the wider fix that the branch split off two findings, option B of finding
  115 and option C of finding 116. The branch applied option D of finding
  115 and option B of finding 116.
- **Location:**
  - `scripts/large/benchmark.ts`, `benchmark`: the loop of the `build`
    scenario and the loop of the browser scenarios, each with its own states,
    cold reset, and labels.
  - `scripts/large/render_store.ts`, `renderStorePreparation`, which
    discovers the cache namespace from the announcements of the children and
    resets it, and `resetRenderStore`, which empties the render kind.
  - `scripts/large/fixture_cache.ts`, `fixtureCacheHome`, the cache home of
    each generated fixture.
  - `scripts/large/build_measurement.ts`, `measureBuild`.
  - `scripts/large/acceptance_build.ts`, `acceptanceForFixture`, the Cargo
    release build of the native binary that `benchmark` runs once when the
    selection holds `build`, `serve`, or `startup`.
  - `tests/large_build_report.test.ts`, `tests/large_benchmark.test.ts`, and
    `tests/large_build_liveness.test.ts`, the tests of the scenarios.
  - `tests/fixtures/large/README.md`, the paragraphs on the cold and warm runs
    and on the cache home.
  - `docs/protocol/mokly-timings.md`, section "Scale Fixture".
- **Reason:** One scheduler for every scenario changes the Serve and Changes
  scenarios, which lie outside the purpose of the branch that found the
  problem.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Large benchmark:** the opt-in harness under `scripts/large/`, run with
    `npm run benchmark:large`. It measures the `build`, `serve`, `changes`, and
    `watch` scenarios on a generated large fixture.
  - **Cache home:** the folder that the platform cache variable of a Mokly
    process names: `XDG_CACHE_HOME`, `HOME` on macOS, or `LOCALAPPDATA` on
    Windows. The Mokly cache of each repository path is one namespace below
    it.
  - **Render kind:** the `renders` folder of a cache namespace. It holds the
    render store and its lease files.
  - **Cold run:** a measured run that starts with an empty render store. Its
    warm run then reuses the documents that the cold run stored.
- **Background:**
  - The timings contract, `docs/protocol/mokly-timings.md`, "Scale Fixture",
    measures `build`, Serve, and Changes each in a cold run with an empty
    render store and in a warm run that keeps the documents of the cold run.
    Other heavy work stays idle meanwhile.
  - The browser loop of `benchmark` has run a `cold` and a `warm` state since
    commit `d935e6a66` (#199, 2026-10-25). Commit `104123bb7` (#394,
    2026-11-20) added the reset of the render kind before each cold state of
    that loop, and the warm seed.
  - Commit `2252c571e` of 2026-12-02 added the cold and warm pair of `build`
    as an option that only the command wrapper `scripts/large/cli.ts` passed,
    with no test. A direct `benchmark` call ran one build with no reset and no
    state label, and the report and liveness tests called that path. Review
    round 2 of 2026-12-02 found this as finding 116.
  - The same review found, as finding 115, that the cold reset deleted the
    whole `renders` folder of the namespace in the cache home of the caller,
    lease files included. Another live `build` or `publish` on the fixture
    could hold a lease there.
  - The direct fixes of review round 2:
    - The `build` scenario runs its cold and warm pair for every caller. The
      report test seeds a stored entry, then checks that the cold build finds
      it gone and that the warm build finds the entry of the cold run. Each
      build result records its announced cache directory.
    - Each generated fixture gets one owned cache home beside the fixture and
      outside its repository. `benchmark` sets it for every child of every
      call on that fixture, and the harness removes it with the fixture. The
      reset empties only the render kind of that home, after the children of
      the harness stop.
    - On macOS the cache variable is `HOME`, so the owned home also moves the
      configuration and the caches of the package manager of each child.
  - `benchmark` still holds two state loops. The `build` scenario runs `cold`
    and `warm` in one loop. The browser scenarios run `cold` and `warm` in
    another loop, and `watch` runs one `live` state there. Each loop calls the
    reset and builds its own labels.
  - The label of a run comes from the schedule, not from what the run saw. It
    is right only while the reset removes the folder that holds the store: the
    reset deletes `renders`, and the store lives in `renders/v2`
    (`Kind::namespace` in `crates/mokly-compare/src/cache_types.rs`).
  - All calls on one fixture share its owned home, and the next call keeps
    the source, dependency, and bundle kinds of the last call warm.
- **Problem:** After review round 2, the `build` scenario and the browser
  scenarios each keep their own states, cold reset, and labels, and each label
  comes from the schedule. All benchmark calls on one fixture share one cache
  home, so the cold reset of one call can delete the entries of another call
  that runs at the same time.
- **Impact if no action:** A new scenario or a change of one loop can again
  give a run with no reset or no label, as finding 116 found for `build`, and
  no test of the other loop fails. Two calls on one fixture at once measure
  the state of each other.
- **Root question:** How does each benchmark scenario get its cache states, its
  cold resets, its labels, and a cache home that no other run uses, from one
  owner?
- **Options:**
  - **A.** One scheduler, and keep the cache home of each fixture. Move the
    state loop into one function that every scenario uses. It runs `cold`
    then `warm`, or `live` for `watch`. It resets the render kind before each
    cold state, after the children of the harness stop, and it builds each
    label from the state. Cost: two calls on one fixture at once still share
    one home. Effort: Medium.
  - **B.** One scheduler that also owns one cache home for each benchmark
    call, as A, for all the scenarios of the call:
    - The call creates its home beside the fixture and outside its
      repository, and uses it for its untimed preparation, such as the cache
      discovery.
    - Every call runs one untimed priming run before its first cold run, so
      that the source, dependency, and bundle kinds are warm.
      `tests/fixtures/large/README.md` asks for this: "Source, dependency,
      and bundle caches stay in place." The acceptance build cannot do it,
      because `acceptanceForFixture` runs only a Cargo build and a digest
      check, and it starts no Mokly process.
    - A call that runs only `watch` has no cold run. Today it reuses the warm
      home of the fixture. Under B it starts in a new, empty home, so its
      first edits can render views that the warm home held.
    - The call resets only the render kind of its home, after its own children
      stop, and removes the home when it ends.
    - Cost: each call warms the other kinds again, which the home of each
      fixture avoids. Two calls on one fixture never share a home.
    - Effort: Medium.
  - **C.** B, and record on each result the hits, misses, and writes of its
    last `render.store` state record, beside its announced cache directory, so
    that a reader can check each label against what the run saw. Cost: a cold
    run can still show hits of documents that the same run stored, so the
    counts are evidence for a reader, not a check. Effort: Medium.
- **Left out:**
  - A reset operation in Mokly that knows the leases. It cannot give an empty
    store while another command holds entries, so a cold run would still need
    a check of the other holders, and it adds a reset interface.
  - A check for other lock holders before each reset, for example with
    `lsof`. It adds a benchmark rejection, which needs the user, some hosts
    lack the tool, and the check races.
  - The ownership stated only in the fixture README. It changes no code, so
    the class can come back.
  - A product switch that skips the store reads of a cold run. The contract
    asks for an empty store.
  - A copy of the fixture at a new path for each call. It copies the installed
    dependencies and changes the checkout under measurement.
  - A new Mokly setting for the cache folder. The platform cache variables
    exist, and the store page says that the store has no setting.
  - One run labelled from evidence, with the one-run default kept. It breaks
    the pair of the contract.
- **Wider fix:** B. One owner then gives every scenario its states, its resets,
  its labels, and a home that no other call shares, so no scenario can keep an
  unlabelled path or reset the entries of another run.
- **Previous examples:**
  - Commit `104123bb7` (#394, 2026-11-20): it added the reset of the render
    kind to the cold state of the browser loop only.
  - Commit `2252c571e` of 2026-12-02: the `build` pair as an option of the
    wrapper only, with no test, which finding 116 found.
  - The reset of the `build` pair in the cache home of the caller, which
    finding 115 found.
- **Related:**
  - `plans/follow-ups/render-lease-stripes-hold-neighbours.md`: the same
    store folder. The cold reset empties `renders/`, lease files included,
    and the run labels hold only while the store lives there. Options B, D,
    E, and F of that item need a new store folder, and its option G gives
    each release its own folder.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: a shared
    measurement. Every scenario runs with `--debug-timings`, so its cold
    runs can drop more offers. Option C of that item removes the extra
    drops.
  - `plans/follow-ups/cli-integration-tests-use-host-cache.md`: the same
    class. Its option A gives each test command its own `Cache`, as option
    B here gives each benchmark call its own home.
  - `plans/follow-ups/eager-base-competes-with-head-usage.md`: the same
    reset. Its task relies on `resetRenderStore` keeping the source,
    dependency, and bundle entries between runs, which the home of each call
    of B changes.
  - `plans/follow-ups/default-sidecar-count.md`: the same code. It cites
    `emptyCacheRoot` and `moklyCacheEnvironment` of `benchmark` as the way to
    give each run an empty store.
  - `plans/follow-ups/large-react-head-validation-timing.md`: the same
    home. Its warm-edit rounds run `--scenario watch` alone on one fixture,
    and B gives each such call a new home.
  - `plans/follow-ups/cloud-cache-line-names-unreachable-directory.md`: the
    same line. It changes the `Mokly cache:` line that
    `renderStorePreparation` parses in `scripts/large/render_store.ts`, and
    the cache discovery of options A and B reads that line.
  - `plans/follow-ups/large-build-benchmark-overhead.md` and
    `plans/follow-ups/large-benchmark-liveness.md`: the same file. They
    change the `build` loop and the browser loop of `benchmark`.
- **Recommendation:** B. It gives one owner to the states, the resets, the
  labels, and the home of every scenario of a call. A costs less when two
  calls never share a fixture, as the idle rule of the contract asks.
- **Action:** fix after merge, apply B, because one scheduler for every scenario
  changes the Serve and Changes scenarios, outside the purpose of the branch
  that found it.
