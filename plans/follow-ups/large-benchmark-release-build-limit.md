# The large benchmark's build nears its limit

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`, finding 3 of the
  benchmark of the Layers tree in Milestone 19 of the element inspection plan.
- **Location:** `scripts/large/acceptance_build.ts:54-72`
  (`buildAcceptanceBinary`, with `timeout: 600_000` at line 70),
  `scripts/large/cli.ts:20-23` (the build of isolated generation) and
  `:45-50` (the failure message), and `tests/fixtures/large/README.md:102-108`,
  which says that the harness builds the release binary first.
- **Reason:** The benchmark is opt-in, a second run passes, and the change
  that measured it changed no harness file.

- **Terms:**
  - **Large benchmark:** `npm run benchmark:large`, the opt-in harness in
    `scripts/large/` that measures build, Serve, Changes, and watch on the
    generated large fixture.
  - **Acceptance build:** the optimized release binary that the harness
    builds before its `build`, `serve`, and `startup` scenarios, and that
    `npm run fixture:large -- --toolchain install` builds for isolated
    generation. The harness installs it in the host native package,
    `packages/native-{target}` (`scripts/release/targets.mjs:46`).
  - **Workspace mode:** `--toolchain workspace`, the default
    (`scripts/large/options.ts:18`), which runs the fixture with the
    repository's own packages.
- **Background:**
  - `buildAcceptanceBinary` runs
    `cargo build --locked --release --package mokly-cli --bin mokly --target {host triple} --target-dir target/release-native`
    with `CARGO_BUILD_JOBS=4`, `CARGO_PROFILE_DEV_DEBUG=0`, and
    `CARGO_INCREMENTAL=0`, and Node's `execFile` stops cargo after 600 s.
  - At the limit, `execFile` rejects with Node's
    `Command failed: cargo build --locked --release …` and cargo's output, and
    `scripts/large/cli.ts:45-50` prints only that message. Nothing in it
    names the 600 s limit or says that a second run builds only the rest.
  - On 2026-12-09, on a shared machine with 4 vCPUs and a load average of 2
    to 8, a cold acceptance build with that command took 541 s and 1.4 GB of
    disk. The fixture was
    `npm run fixture:large -- --variant html --areas 2 --screens 12 --rows 8 --root .context/large-html`.
    The benchmark run itself,
    `npm run benchmark:large -- --root .context/large-html --scenario serve --sidecars 2`,
    then found the build fresh and took 12 s. No build passed the limit.
  - The README gives no duration and no limit for this build.
  - Cargo keeps the crates that it finished, so a second run after a stop
    builds only the rest.
  - The `build` scenario's own deadline is a liveness window: each line of
    output restarts it (`scripts/large/build_liveness.ts`). The coordinator
    chose that, option C, for the user on 2026-10-28, and that answer covers
    the `build` scenario's deadline only.
- **Problem:** A cold acceptance build on a slower or busier machine can pass
  the 600 s limit, 59 s above the measured 541 s, and the benchmark or the
  isolated generation then fails before it measures, with a message that
  does not say why.
- **Impact if no action:** A first run can fail on a shared machine, and the
  reader does not know that a second run passes.
- **Root question:** How does a first benchmark run on a busy machine get its
  release binary without a failure that the reader cannot explain?
- **Options:**
  - **A.** Add one sentence to `tests/fixtures/large/README.md`. It says that
    a cold release build can take about 9 minutes on 4 CPUs, that the harness
    stops it after 600 s in workspace mode and in isolated generation, and
    that a second run builds only the rest. Effort: Small.
  - **B.** Restart the limit at each line of cargo's output, as the liveness
    window of the `build` scenario does. This changes a time limit, which
    the answer of 2026-10-28 does not cover. Effort: Medium.
  - **C.** Change nothing, because a second run passes. Effort: Small.
- **Left out:**
  - A longer fixed limit, because it still stops a slow healthy build at some
    point, and a liveness window does not.
  - A failure message at the limit that names the limit and the second run.
    It helps only after a failure, while A tells the reader before the first
    run. A branch that takes A can add it in the same change.
- **Wider fix:** B. It is blocked, because it changes a time limit.
  `plans/follow-ups/large-benchmark-liveness.md` asks the user the same
  question for the fixed Changes wait of the same harness, and an answer
  there that chooses a progress signal covers this limit too.
- **Previous examples:** `plans/follow-ups/large-benchmark-liveness.md`, the
  fixed 60 s Changes wait of the same harness.
- **Related:**
  - `plans/follow-ups/large-benchmark-liveness.md`: the same class, a fixed
    limit where a progress signal exists. One branch can take both.
  - `plans/follow-ups/eager-base-competes-with-head-usage.md` and
    `plans/follow-ups/compact-copies-after-preparation.md`: they run the
    benchmark in one checkout for each arm, so each arm runs a cold
    acceptance build under the same limit.
  - `plans/follow-ups/local-test-binaries-fill-disk.md`: a weak link. It
    names the settings of this build at `acceptance_build.ts:66-67`, and the
    1.4 GB of the release build adds to the disk use that it records.
  - `plans/follow-ups/large-benchmark-memory-default.md`: a weak link, another
    fixed stop of the same harness, whose option D changes the same README.
  - `plans/follow-ups/css-bundling-global-pool.md` and
    `plans/follow-ups/early-base-capture-evicted-results.md`: weak links.
    Their steps run `--scenario serve` or `--scenario build`, so their first
    run meets the same limit.
- **Recommendation:** A. One sentence tells the reader what to expect, with
  no risk.
- **Action:** fix after merge, apply A, because the benchmark is opt-in and a
  second run passes.
