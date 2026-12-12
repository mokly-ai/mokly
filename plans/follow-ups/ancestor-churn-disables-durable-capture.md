# Unrelated ancestor changes can disable durable capture

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-11-19, at the request of the performance orchestrator, from
  the controlled ancestor churn runs of the Rust plan test investigation on
  branch `calummoore/mokly-flaky-saved-plan-test-5sod`.
- **Location:** `packages/mokly/src/sidecar/resolution-evidence.ts:173` to
  line 176 (`ResolutionEvidence.capture`) and line 179 (`package`),
  `packages/mokly/src/sidecar/package-lookup.ts:51` to line 58
  (`ancestorNodeModules`),
  `packages/mokly/src/sidecar/physical-inputs.ts:157`
  (`PhysicalInputs.directory`) and line 181 (`candidate`),
  `packages/mokly/src/sidecar/physical-path-inputs.ts:116` to line 142
  (`PhysicalPathInputs.pathLinks`),
  `packages/mokly/src/sidecar/physical-input-reader.ts:131` to line 150
  (`PhysicalInputReader.linkTarget`),
  `packages/mokly/src/sidecar/capture-paths.ts:59` to line 112,
  `packages/mokly/src/sidecar/capture-durability.ts:57` to line 65, line 110
  to line 117, and line 153 to line 211,
  `packages/mokly/src/sidecar/capture-runtime.ts:76` to line 121,
  `crates/mokly-render/src/edit_plans.rs:60` to line 68,
  `crates/mokly-sidecar/src/durable_recipe.rs:31` to line 35,
  `docs/protocol/mokly-base-cache.md:176` to line 224, the section "Stable
  Capture", `docs/protocol/mokly-sidecar-plans.md:71` to line 75 and line 112
  to line 135, and `docs/protocol/mokly-sidecar-recipes.md:37` to line 40 and
  line 45 to line 48, in the section "Capture Modes".
- **Reason:** The performance orchestrator deferred this real-use
  investigation and authorized no product change in the branch that found
  the mechanism, which changes no product code.

- **Source:** Implementation.
- **Category:** Performance.
- **Terms:**
  - **Capture witness:** the identity and change stamps of one folder or
    metadata file that a captured compile used. The sidecar reads them again
    after the compile.
  - **Mature:** a witness whose change time is at least 50 ms old when the
    sidecar first observes it. With whole-second stamps, the limit is 2.1 s.
  - **Durable evidence:** reuse evidence whose witnesses were all mature at
    their first observation and unchanged after the compile.
  - **Absent lookup:** a path that resolution can try but that does not
    exist, such as a `node_modules` folder in an ancestor folder. The
    evidence records it as absent.
  - **Plan record:** the resolution plan of one captured compile, which the
    core of a Serve head keeps with the reuse evidence of that compile.
  - **Marked edit compile:** a Serve edit compile with the marker
    `uncaptured: "serveEdit"`, which a later edit of the same process can
    reuse.
  - **Private lookup files:** the lookup files that a marked edit compile
    keeps for its own reuse checks, as
    [Private Folder Files](../../docs/protocol/mokly-sidecar-folder-reuse.md#private-folder-files)
    defines them.
- **Background:**
  - The performance orchestrator was the coordinating session of the Serve
    speed work of 2026-11-18 to 2026-11-24.
  - A Mokly build or Serve session runs a Rust core and Node sidecars. A
    sidecar runs esbuild. A captured compile, in the `full` capture mode,
    also returns reuse evidence: the files, folder lists, and absent paths
    that resolution read.
  - Serve's head sends captured compiles only until it publishes its first
    state, at `docs/protocol/mokly-sidecar-recipes.md:45` to line 48, in the
    section "Capture Modes". Its later edits record no capture witnesses, at
    line 37 to line 40. So they never give durable evidence or a plan record.
    A marked edit compile keeps its private lookup files and preview link
    targets as reuse evidence. A later edit of the same process can reuse it
    under the live checks of
    [Reuse And Identity](../../docs/protocol/mokly-sidecar-recipes.md#reuse-and-identity).
  - What durable evidence enables:
    - The bundle cache, the disk cache of compiled bundles, admits only a
      compilation with complete and durable evidence, at
      `durable_recipe.rs:31` to line 35. A later process can then load the
      compilation instead of compiling again.
    - The core keeps a plan record only from complete and durable evidence,
      at `edit_plans.rs:66`. A Serve edit with a current record sends the
      plan and makes no native attempt. It makes one esbuild call when its
      guarded result stands, and never more than two, under the
      [guarded attempt rules](../../docs/protocol/mokly-sidecar-plans.md#guarded-attempts).
    - Without a record, the edit starts with the native attempt, in which
      esbuild resolves each import itself. A planned attempt can follow.
      `docs/protocol/mokly-sidecar-plans.md` states these rules.
  - Evidence that is not durable is a safe refusal, because it only removes
    reuse. It keeps every in-process reuse rule. But a later process cannot
    load the compilation, and no Serve edit reuses its plan. Mokly prints
    nothing for this. Section "Stable Capture" of
    `docs/protocol/mokly-base-cache.md` states this rule. It also says that an
    unrelated change in a folder on the path to a recorded input can prevent
    the store.
  - Why every ancestor folder is a witness:
    - For each bare import, the sidecar records a `node_modules` candidate in
      every ancestor folder of the importer, up to `/`. It does this also
      when a nearer folder holds the package. The loop is at
      `resolution-evidence.ts:173` to line 176 (`ResolutionEvidence.capture`).
      It takes the folders from `package-lookup.ts:37`
      (`packageDirectories`), which walks the ancestors at line 51
      (`ancestorNodeModules`). An absent candidate becomes an absent input,
      at `physical-inputs.ts:181` (`PhysicalInputs.candidate`), through line
      157 (`directory`).
    - For each recorded path, absent paths included, `pathLinks` visits each
      parent folder up to `/`, at `physical-path-inputs.ts:116` to line 142
      (`PhysicalPathInputs.pathLinks`). Each existing folder becomes a
      witness through `linkTarget`, at `physical-input-reader.ts:139`
      (`PhysicalInputReader.linkTarget`). `CapturePaths.walk` does the same
      for each existing path that the sidecar resolves, at
      `capture-paths.ts:59` to line 112.
    - So the witnesses include the repository folder and each folder above
      it, such as the home folder and `/`. The stamps of a folder change when
      an entry is created, removed, or renamed directly in it.
    - `CaptureDurability.observe` rejects a witness that is not mature, at
      `capture-durability.ts:166`. `finish` rejects a witness whose device,
      inode, change time, or modify time changed, at line 185 to line 211.
      Each rejection makes the evidence not durable. Before the compile,
      `prepare` waits once, for at most 50 ms, when a stamp is recent.
  - Controlled Rust evidence, from the test
    `serve_edit_plans_follow_content_import_candidate_manifest_configuration_and_link_changes`
    in `crates/mokly-render/tests/integration/plan_invalidation_tests.rs`, on
    2026-11-19, before the shared fixture helpers:
    - A local diagnostic paused the sidecar after its durability `prepare`
      step. A controller then created and removed one folder directly in one
      ancestor folder of the fixture. Then the sidecar went on. The
      diagnostic was removed after the runs.
    - With the fixtures directly in `target/tmp`, a change in `target/tmp`
      failed each of three cases: "content", "existing import", and "new
      module". Each first capture had `complete: true`, `durable: false`, no
      `uncaptured` marker, a toolchain identity, and no plan.
    - In those three runs, the first rejection was `observe:mature` at
      `target/tmp`, with a witness age of about 2.2 ms. The core kept no plan
      record, and the bundle store got no save.
    - The "content" and "existing import" edits then sent no plan and made
      two esbuild attempts. A planned edit makes one. The "new module"
      fixture never saved, so its mock store reported the missing save.
    - With the fixtures in a private folder in `.context`, a change directly
      in `.context` failed the "content" case. The first rejection was
      `observe:mature` at `.context`, with a witness age of 3,612,506 ns
      against the limit of 50,000,000 ns.
    - That capture had the same flags as above. The test stopped with status
      101 at its check that the first capture is durable and returns a plan.
    - An idle controller, which changed nothing, passed. Without a
      controller, the complete test binary passed 10 of 10 runs, and 3 more
      diagnostic runs passed. All 30 traced first captures of those
      diagnostic runs were durable.
    - These runs show the mechanism. They do not show the cause of any
      earlier natural failure.
  - Node evidence, from the strict build tests `tests/static_config_dir.test.ts`
    and `tests/static_absolute_paths.test.ts`, on 2026-11-19, before the
    shared fixture helpers:
    - The same kind of controller changed `/tmp` during the first capture of
      the configDir test. The first rejection was `observe:mature` at `/tmp`,
      with a witness age of 2,298,203 ns against the limit of 50,000,000 ns.
      The unchanged second build then compiled once instead of zero times, at
      line 57 of the test at commit `76386b810`.
    - A change directly in `.context` failed the absolute paths test in the
      same way. Its first rejection was `observe:mature` at `.context`, with a
      witness age of 1,347,471 ns.
    - In both runs, the first capture had `complete: true`, `durable: false`,
      no `uncaptured` marker, a toolchain identity, and no plan. The first CLI
      load found no record, and the pool skipped the save. The unchanged
      build found no record again and compiled once.
    - A natural run, with no controller change, failed the configDir test in
      the same way. Its first rejection was `finish:sameCaptureStat` at
      `/tmp`. The change and modify times of `/tmp` went from
      1795125558060731481 to 1795125559061722230 ns during the capture. Its
      device, inode, and size stayed equal. Nobody identified the writer.
    - A second natural run of the same test passed. These natural runs were
      local test runs, not real use.
    - The configDir test also failed naturally three times on 2026-11-19,
      with no trace. The runs were a local complete gate, CI run 44578048802,
      and the complete gate of the branch
      `calummoore/fu-config-repository-root-symlink-v8zb`. Each time, the
      unchanged build compiled once at line 57. After each of the two gate
      failures, one isolated run of the test passed. After the CI failure,
      attempt 2 of the run reran the failed jobs, and its full Node suite
      passed all 3130 tests.
  - A natural failure of the test
    `serve_edit_plans_follow_content_import_candidate_manifest_configuration_and_link_changes`
    in `crates/mokly-render/tests/integration/plan_invalidation_tests.rs`,
    on 2026-12-07:
    - The run was the Rust test command of the repository suite,
      `cargo nextest run --locked -p 'mokly-*' -p xtask --no-fail-fast`, on
      the branch `calummoore/mokly-connect-m13-main-merge-and-high-gk1b`,
      with uncommitted changes that do not touch `mokly-render` or the
      sidecar.
    - The failed case was "link", the ninth and last case. Just before its
      `fixture.prepare()`, that case writes its files and makes the
      directory link `alias` in the fixture root, at
      `plan_invalidation_tests.rs:48-56`.
    - The failure text, at `plan_invalidation_tests.rs:57:9`: "assertion
      `left == right` failed: initial capture link". The message comes from
      `"initial capture {name}"` at line 66.
    - The first capture had `complete: true`, `durable: false`, no
      `uncaptured` marker, `plan: false` and `toolchain: true`. The test
      expected `durable: true` and `plan: true`. These are the flags of the
      controlled runs above.
    - 3732 of the 3733 tests of the run passed. The test then passed 10 of
      10 runs alone, on the same build.
    - During the run, an agent of a docs task edited Markdown files under
      `docs/protocol`, `crates/mokly-cli`, `crates/mokly-cli/tests` and
      `plans/follow-ups` of the same checkout. It also ran checks in a new
      folder that `mktemp -d` made under `/tmp`. None of these folders is an
      ancestor of the fixture. A witness changes only when an entry is
      created, removed or renamed directly in an ancestor folder, such as
      `target`, the checkout root, the home folder or `/`. So these known
      writes do not fit the suspected source.
    - Suspected source: a change in an ancestor folder of
      `target/durable-capture-fixtures` during the first capture. Nobody
      traced the run, so the changed folder is not known.
  - A second natural failure of the same test, on 2026-12-08:
    - The run was `cargo xtask check --suite repository`, with
      `CARGO_INCREMENTAL=0`, `CARGO_PROFILE_DEV_DEBUG=0` and
      `CARGO_PROFILE_TEST_DEBUG=0`, on the branch
      `calummoore/mokly-connect-217-d-connect-smoke-checks-im9h`, whose
      changes touch no Rust code.
    - The failure text and the flags of the first capture were the same as
      on 2026-12-07.
    - The run started from an empty `target/`, because an earlier run had
      filled the disk and its `target/` was deleted. The suite runs its
      steps in order, at `xtask/src/check/runner.rs:97-110`: the test builds
      of `test_builds()` come before the Rust tests of `rust_tests`, at
      `xtask/src/check/commands.rs:96-101`. Nextest also builds every test
      binary before it runs a test. So the builds of the suite did not write
      to `target/` while the tests ran, and the writer of an ancestor folder
      during the run is not known. Nobody traced the run.
    - The test then passed 3 of 3 runs alone, and once more in a full
      `cargo nextest run --locked -p 'mokly-*' -p xtask --no-fail-fast`.
  - A third natural failure of the same test, on 2026-12-09:
    - The run was `cargo xtask check --suite repository`, with
      `CARGO_INCREMENTAL=0` and `CARGO_PROFILE_DEV_DEBUG=0`, on the branch
      `calummoore/agents-panel-m49-credits-under-running-holds-q7tc`, whose
      changes touch no `mokly-*` crate and no sidecar code.
    - The failed case was "index priority", not "link". The failure text,
      at `plan_invalidation_tests.rs:57:9`: "assertion `left == right`
      failed: initial capture index priority". The first capture had the
      same flags as on 2026-12-07: `durable: false` and `plan: false`.
    - 2669 of the 2670 tests that ran passed, and the run stopped at this
      failure, with 3805 tests in its list. About an hour before, the disk of the computer had filled up,
      and old test executables under `target/debug/deps` and the folders
      `target/debug/examples` and `target/rust-audit-tool` were deleted, so
      the suite rebuilt some of them in `target/` before its tests. Nobody
      traced the run.
    - The test then passed 1 of 1 run alone, on the same build.
  - Test isolation and its limit:
    - Two shared helpers give each owner its own folder under
      `target/durable-capture-fixtures` in the checkout. They serve 16 tests.
    - `durable_fixture::create(Owner)` in
      `crates/mokly-test-support/src/durable_fixture.rs` has 8 owners. They
      serve 14 Rust tests:
      - 3 tests in `crates/mokly-compare/tests/bundle_pool_tests.rs`
      - 1 test in `crates/mokly-compare/tests/config_dir_pool_tests.rs`
      - 2 tests in
        `crates/mokly-render/tests/integration/plan_invalidation_tests.rs`
      - 7 tests in
        `crates/mokly-render/tests/integration/plan_candidate_tests.rs`, all
        with the owner `RenderPlanCandidates`, through `plan_support.rs:41`
        (`Fixture::new`)
      - 1 test in `crates/mokly-cli/tests/serve_js/postcss_restart_tests.rs`
    - The nine-case test is the controlled Rust test above, in
      `plan_invalidation_tests.rs`. Its owner is `RenderPlanChanges`.
    - `durableRoot(context, owner)` in `tests/helpers/durable_fixture.ts` has
      2 owners. They serve the two Node tests above.
    - #352 added both helpers on 2026-11-20, with 6 Rust owners for 6 tests.
      On 2026-11-21, #450 added the owner `RenderPlanCandidates`. On
      2026-11-22, #470 added the owner `ServePostcssRestart`. The runs with
      the helpers below used the 6 Rust owners of #352.
    - Each helper creates the `rust` and `node` folders and every owner folder
      of its runtime before it returns a fixture. Only the tests of an owner
      create or remove entries in its folder. The 7 tests of
      `RenderPlanCandidates` take one lock in `plan_support.rs`, so they run
      one at a time. Each scoped child goes after use, and the empty owner
      folders stay. The anchor is the `target` folder of the checkout, also
      when `CARGO_TARGET_DIR` names another folder.
    - Matching controls with the helpers passed. A change in `target/tmp`
      came during a capture of two `bundle_pool_tests` tests of
      `mokly-compare`. A change in `/tmp` came during the configDir test, and
      a change in `.context` during the absolute paths test. Each capture
      stayed durable, with its plan. The four idle runs passed too.
    - A change inside each source root was still rejected at
      `finish:sameCaptureStat`. Late helper calls changed no active ancestor.
      Four probes made and dropped a fixture of another owner during a
      capture, with the same and the other runtime. During a Rust capture, the
      Node owner folders grew from 0 to 2. During a Node capture, the Rust
      owner folders grew from 0 to 6. Both captures kept their ancestors.
    - With the helpers, the three complete Rust test binaries passed 10 of 10
      runs each. Their tests passed in total: 30 in `bundle_pool_tests`, 10 in
      `config_dir_pool_tests`, and 1030 in `integration_tests` of
      `mokly-render`. Ten paired runs of the two Node test files passed all 20
      tests. No test failed, was ignored or filtered, or was skipped or
      cancelled.
    - The performance orchestrator accepted this mechanism as the reason for
      the fixture isolation. It did not accept it as a trace of the earlier
      natural failures.
    - Before these helpers, the nine-case test used one private folder
      directly in `target`. Controlled runs of that layout made one change
      directly in `.context` and three changes in `target/tmp`. In each run,
      all nine first captures stayed durable, with plans and the required
      saves. An idle run passed too. A change inside a fixture root was still
      rejected, at `finish:sameCaptureStat`.
    - With that layout, the complete test binary passed 10 of 10 runs, with
      103 tests each. No test failed, was ignored, or was filtered. A source
      audit then found no other direct writer of `target` in that test
      binary, and no Cargo build ran beside the tests. This result does not
      trace the natural failure of this test on 2026-11-18, when its "existing
      import" edit sent no plan.
    - The helpers isolate only the changes that fixtures make. Another writer
      can still make a capture not durable. It can write in `target` or in a
      folder above it, such as the checkout folder, the home folder, or `/`.
    - A traced case on 2026-12-02: CI run 46901711832 failed
      `editor_file_removals_keep_checked_plans_and_native_results` in
      `crates/mokly-render/tests/integration/plan_candidate_tests.rs` with
      `remove=true` at line 39, where it expects a sent plan. A concurrent
      test of the same binary ran `mokly build` with the host cache home. On a
      machine without `~/.cache`, that build creates the folder in the home
      folder. A local loop that made and removed a folder in the home folder
      during the test failed it at the same line in 6 of 6 runs. Without the
      loop, 6 of 6 runs passed. The branch
      `calummoore/mokly-storybook-integration` gave that build its own cache
      home.
    - An occurrence on 2026-12-08, not traced: on the branch
      `calummoore/agents-panel-m35-session-tabs-crsp`, which changes nothing
      under `crates/mokly-*`, `cargo xtask check --suite repository` failed at
      test 2486 of 3625.
      `added_modules_keep_current_plans_but_stale_candidates_reject_them` in
      `crates/mokly-render/tests/integration/plan_candidate_tests.rs`
      panicked at line 136, where it expects a sent plan, with "assertion
      `left == right` failed: stale=false, left: false, right: true" after
      0.896 s, while the full suite ran in parallel. A rerun alone passed 10
      of 10 runs, in 1.2 to 1.5 s each:
      `cargo nextest run --locked -p mokly-render --test integration_tests -E 'test(added_modules_keep_current_plans_but_stale_candidates_reject_them)' --stress-count 10`.
      The suspected source is the one above: another writer changed an
      ancestor folder during a capture, under the load of the full run. The
      checkout is not inside a `.context` folder.
    - A further case on 2026-12-08: a local run of
      `cargo nextest run -p mokly-css -p mokly-compare -p mokly-render -p mokly-server`
      on the branch `calummoore/build-memory-when-most-views-are-added-i4cl`
      failed `added_catalogue_entries_keep_only_current_plans_and_native_results`
      in `crates/mokly-render/tests/integration/plan_candidate_tests.rs` at
      line 161, with "assertion `left == right` failed: stale=false", left
      `false`, and right `true`. The same test passed 5 of 5 runs alone and
      two later full runs of the four crates. The branch does not touch the
      bundle or plan code, and its checkout is not inside a `.context`
      folder. A concurrent test of the four crates that writes in `target` or
      in a folder above it is the likely writer.
    - An occurrence on 2026-12-09, not traced: on the branch
      `calummoore/agents-panel-1520-a-dot-branch-names-7nrs`, which changes
      nothing under `crates/mokly-*`, `cargo xtask check --suite repository`
      failed at test 2502 of 3625.
      `selectable_and_hidden_preferred_candidates_reject_plans_and_match_native_results`
      in `crates/mokly-render/tests/integration/plan_candidate_tests.rs`
      panicked at line 96 with "initial capture extension-only file", left
      `durable: false, plan: false`, right `durable: true, plan: true`, after
      7.6 s. Three reruns alone passed. The next two full runs of the suite
      passed. The suspected source is the one above. That run also had little
      free disk space, after earlier runs ran out of it.
    - Another case on 2026-12-08: a local run of
      `cargo xtask check --suite repository` on the branch
      `calummoore/smaller-json-milestone-8-records-by-qmnl` failed
      `serve_edit_plans_follow_content_import_candidate_manifest_configuration_and_link_changes`
      in `crates/mokly-render/tests/integration/plan_invalidation_tests.rs` at
      line 57, with "assertion `left == right` failed: initial capture
      existing import". The first capture had `durable: false` and
      `plan: false`, where the test expects `true` for both. The same test
      passed 1 of 1 run alone, with the package selection of the suite,
      `cargo nextest run --locked -p "mokly-*" -p xtask`, and a filter for its
      name. The branch does not touch `mokly-render` or the sidecar, and
      its checkout is not inside a `.context` folder. A writer in `target` or
      in a folder above it, such as another test of the suite or another
      process of the computer, is the likely source.
    - A checkout or worktree inside a `.context` folder still has that
      `.context` folder and its task folder as ancestors of `target`. Agents
      run many worktrees there. The helpers cannot isolate those ancestors
      without a product hook, and no such hook exists. CI and a normal
      checkout do not have such an ancestor.
  - Real use, not measured: a real repository has the same shared ancestor
    folders, such as the home folder. Another program can add or remove an
    entry there during or just before a captured compile. Then the evidence
    is not durable, the bundle cache stores nothing, and Serve edits of those
    settings start with the native attempt. The natural configDir run above
    shows that a shared ancestor can change during a capture with no
    controller. Nobody has seen this in real use or measured how often it
    happens.
  - Gate runs on 2026-12-08, on the branch
    `calummoore/mokly-config-parts-jx9q`, failed once each on three Rust
    tests under the full parallel run. Only the first of them showed
    `durable: false` in its output. For the other two, "not durable" is an
    inference from their symptoms, a missed save and an extra compile. Each
    one passed alone and in the next full run:
    `plan_invalidation_tests::serve_edit_plans_follow_content_import_candidate_manifest_configuration_and_link_changes`
    (`durable: false, plan: false`),
    `plan_candidate_tests::an_unrelated_broken_link_rejects_the_plan_and_keeps_native_results`
    (`BundleStore::save` never called), and
    `postcss_restart_tests::a_warm_restart_takes_the_postcss_module_and_environment_of_its_process`
    (compiles `(1, 1)` against `(0, 1)`). Nobody confirmed that ancestor churn
    caused them.
- **Task:**
  1. Reproduce and trace on a real repository with a Mokly catalogue. Run
     Serve with a bundle cache, once idle and once with controlled changes in
     an ancestor folder, such as the home folder. Time each change to fall in
     a first captured compile, as the controlled Rust runs did.
  2. For each capture, record `complete`, `durable`, the first rejected
     witness, its check, its path, and its age.
  3. Measure these values in each run:
     - the plan records that the core keeps
     - the saves that the bundle cache admits
     - the Serve edits that start with the native attempt, and the esbuild
       attempts of each edit
     - the peak memory of the core and the sidecars
  4. Keep each run within safe limits. Check the free memory and disk space
     before each run. Stop a run before either gets low. Remove each folder
     that a controller makes.
  5. Evaluate whether each ancestor witness of an absent lookup is necessary
     for coherence. Coherence means that a kept plan or a stored compilation
     never keeps a module selection that a fresh compile would change. The
     decision at `docs/protocol/mokly-sidecar-plans.md:124` to line 127
     ([Edit Requests](../../docs/protocol/mokly-sidecar-plans.md#edit-requests):
     "Decision: a record needs complete and durable ...") states
     this need. Record the evidence for each kind of witness.
  6. Make no product change. Give the results to the performance
     orchestrator. Ask it before any change to a durability requirement in
     `docs/protocol/mokly-base-cache.md` or
     `docs/protocol/mokly-sidecar-plans.md`.
- **Impact if no action:** When another program changes an ancestor folder
  during the first captured compiles, Serve edits lose plan reuse for the
  rest of the session. The bundle cache also stores nothing, so a later
  process compiles again. Mokly shows no message. Nobody knows how often this
  happens.
- **Needs:** A real repository with a Mokly catalogue. A machine where
  controlled changes in an ancestor folder are safe. Local diagnostics that
  are removed after the runs. An answer of the performance orchestrator
  before any product change.
- **Done when:** This item records the idle and churn measurements and the
  coherence evaluation, and the performance orchestrator has answered
  whether a durability requirement changes.
- **Related:**
  - [Candidate names](../../docs/protocol/mokly-sidecar-plans.md#candidate-names)
    in the plan protocol: in a recorded directory with candidate names, the
    plan check ignores an added entry whose name is not a candidate, such as
    an editor swap file. So a kept record stays usable through unrelated
    additions in its recorded directories. The core still keeps a record only
    from a durable capture, and a `serveEdit` request keeps none. So candidate
    names cannot give plan reuse to a session whose first captures kept no
    record. That case stays with this item.
  - [in-process-resolution-coherence.md](./in-process-resolution-coherence.md):
    it records the stale module selections that the durable check keeps out
    of the bundle cache. A narrower witness rule from this task must still
    keep them out.
  - [shared-target-folder-stale-paths.md](./shared-target-folder-stale-paths.md):
    the same rule. The test isolation above keeps the durable capture
    fixtures under `target/durable-capture-fixtures` of the checkout, also
    when `CARGO_TARGET_DIR` names another folder. A `mokly-test-support`
    library that another checkout compiled into a shared target folder keeps
    the folder of that checkout, so its fixtures go there. That item decides
    how each checkout uses only its own compiled units. Neither item waits for
    the other.
  - [sequential-evidence-capture-cost.md](./sequential-evidence-capture-cost.md):
    the same capture code, because a narrower witness rule from this task
    changes the cold capture cost that it records.
  - [non-serve-process-cache-homes.md](./non-serve-process-cache-homes.md):
    test children that use the host cache home. Such a child can add a folder
    to the home folder during another test's capture, as in the traced case
    above.
  - [capture-mount-root-match.md](./capture-mount-root-match.md): the same
    ancestor witnesses. On Windows, a mounted folder on the walk keeps the
    compilations of its volume out of the bundle cache.
  - [stylesheet-cache-across-restarts.md](./stylesheet-cache-across-restarts.md):
    the same stable capture rule, which its parked store would use to admit
    records.

  - `plans/follow-ups/flaky-bundle-pool-restart-test.md`: the same mechanism.
    Its `NoRecord` failure is the missing record of a first capture that is
    not durable.
