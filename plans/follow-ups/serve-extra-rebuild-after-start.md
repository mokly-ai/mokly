# Serve rebuilds once after start with no edit

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-07, from the branch `calummoore/mokly-connect-m13-main-merge-and-high-gk1b`: the source of the flaky Serve test `vite_rebuild_evaluates_an_edited_native_child_behind_an_unchanged_entry`, whose wait that branch fixed.
- **Location:**
  - The rule: the section "Watch Targets And Readiness" of `docs/protocol/mokly-watch.md`. `changed` at `crates/mokly-cli/src/serve_watch_files.rs:55-75`, with its margins at `:17-21`. `WatchedInputs::begin` at `crates/mokly-cli/src/serve_watch.rs:115-118`, which records the start of each preparation, and `replay` at `:101-110`, which sends the changes.
  - The test helpers: `Serve::options` and `Serve::durable` at `crates/mokly-cli/tests/serve_js/support.rs:40-65`, which write the fixture and then start Serve, and `Serve::ready` at `:184-230`. `fixture::project` at `crates/mokly-cli/tests/serve_js/fixture.rs:30-38`, which both helpers call to write the fixture files and the `node_modules` link to the workspace.
  - The test: `crates/mokly-cli/tests/serve_js/watch_tests.rs:60-107`.
- **Reason:** The branch that found it changes `mokly connect` and its release, and the fix changes the shared helpers of the Serve tests under `crates/mokly-cli/tests/serve_js`.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Serve:** `mokly serve`, the command that builds a catalogue, serves it, and builds it again after a change of a watched input.
  - **Preparation:** one build of the catalogue in Serve, at the start or after a change, whose result Serve adopts when it completes.
  - **Exact input:** a file that Serve watches by its own path, outside the watched folders, such as a package manifest under `node_modules`.
  - **Revision:** the number of the catalogue state on the Serve event stream `/mokly-viewer/events`, which grows with each rebuild.
  - **Warm worker:** the sidecar Node process that rendered the last build and keeps each loaded module until a manual rebuild, the key `r`, starts another.
- **Background:**
  - The section "Watch Targets And Readiness" of `docs/protocol/mokly-watch.md` gives this rule for an exact input in a folder that the watcher did not observe when the preparation began: "Serve treats each such regular file as changed when its modification time falls between the start of the preparation and the moment of the check. The window opens 100 milliseconds before the start". Serve then rebuilds after it adopts the preparation, at the start and after each rebuild.
  - The same section rejects a window of two seconds for every file, "because files written just before startup, such as a generated catalogue, would rebuild it once more". So the rule accepts one more rebuild for a file that was written in the last 100 milliseconds before the start.
  - `changed` applies the window. `replay` sends a change for each such file to the new watcher.
  - Each Serve test under `crates/mokly-cli/tests/serve_js` writes its fixture in `Serve::options` or `Serve::durable` and starts `mokly serve` at once. So a fixture file can fall in the window.
  - Other Serve tests write their fixture and start Serve with their own code, not with these helpers. Examples are `crates/mokly-cli/tests/serve_rebuild_tests.rs:81`, which asserts exact revisions at `:114` and `:118`, `crates/mokly-cli/tests/serve_watch_tests.rs:94`, `crates/mokly-cli/tests/opaque_asset_rebuild_tests.rs:121`, `tests/serve_generation_release.test.ts` and `tests/browser/large_watch.spec.ts`. Nobody checked whether their fixtures hold an exact input in a folder that the watcher does not observe.
  - Both helpers call `fixture::project`, which writes `specs`, `mokly.config.json`, the screen and its CSS Module, and the sidecar package. It also links `node_modules` to the `node_modules` of the workspace, at `fixture.rs:33`.
  - The test `vite_rebuild_evaluates_an_edited_native_child_behind_an_unchanged_entry` sets `{"vite":true,"moduleResolution":{"packageRoots":["installed"]}}`. It writes `installed/package.json` and the package `installed/node_modules/fixture-native` with `package.json`, `index.mjs` and `child.mjs`. The child exports `label = 'Before'`.
  - The test waits for the first build, writes `After` into `child.mjs`, and presses `r`. Then it waits with `Serve::ready` and asserts that the document holds `>After</h1>`.
  - `Serve::ready(previous, text)` waits up to 30 seconds for the first revision of at least `previous + 2` whose index is complete and whose Home document holds `text`.
  - Until 2026-12-07 the test waited with the text `</h1>`, so any new revision passed. Since then it waits for `>After</h1>`, and every assertion stays.
  - Runs of 2026-12-07 on Linux, with the test build `target/debug/mokly`:
    - Before the fix, the test failed once in its first run after the build, with the panic at `watch_tests.rs:106:5` and `>Before</h1>` in the document. Then it passed 10 of 10 warm runs, 5 of 5 with a cold page cache, 15 of 15 with 3 copies at once, 5 of 5 in the whole `serve_js_tests` binary, and 10 of 10 beside 8 busy loops.
    - A temporary edit added a delay between the first wait and the edit. With the old wait, 0 of 3 runs passed at 150 ms, 0 of 3 at 400 ms, and 1 of 3 at 1,000 ms. With the wait for `>After</h1>`, 3 of 3 runs passed at 0, 150, 400 and 1,000 ms. With the new wait and no edit, the test failed after 31.5 seconds with `Elapsed(())` at `support.rs:229:10`.
    - Each of the 8 failed runs printed the extra rebuild with the worker of the first build, and the manual rebuild with a new worker. One run printed these lines, without the lines about Git, which the fixture does not have:

      ```text
      fixture-worker:130792
        ✔ Catalogue ready · 1 screen                                              1.1s
      fixture-worker:130792
        00:42:23  ↻ installed/node_modules/fixture-native/package.json, install… 159ms
      fixture-worker:131119
        00:42:24  ↻ manual rebuild  rebuilt                                      697ms
      ```

    - In that run the first revision was 3. The old wait took revision 5, the extra rebuild with worker 130792 and `Before`. The manual rebuild came at revision 8, with the new worker 131119 and `After`. The terminal cut the rebuild line, so the second path after `install…` is not known.
    - Then Serve started by hand on the same fixture files, for 12 seconds in each run. When the files were written just before the start, 4 of 5 runs printed the extra rebuild after `Catalogue ready`, with the worker of the first build. When `touch -d '-10 seconds'` moved the times of the files back first, 0 of 5 runs printed it.
- **Problem:** When a Serve test writes installed manifests just before Serve starts, Serve rebuilds once more after its first build, with no edit, and publishes the old text with the warm worker. A wait that accepts any new revision can take that rebuild. The runs above show both, and the extra rebuild stops when the file times lie before the window.
- **Impact if no action:** A Serve test whose fixture writes an exact input just before the start gets one more rebuild at a time that it does not control. If its wait accepts any new revision, it fails at random, as this test did six times from 2026-11-27 to 2026-12-06.
- **Root question:** How does each Serve test see only the rebuilds that its own steps cause?
- **Options:**
  - **A.** Change nothing. The known test waits for `>After</h1>` since 2026-12-07. A new test can copy a wait for any new revision and fail in the same way. Effort: Small.
  - **B.** In `Serve::options` and `Serve::durable`, after the fixture is written, move the modification time of each fixture file at least three seconds back with `std::fs::File::set_modified`, before Serve starts. Leave out the `node_modules` link to the workspace that `fixture::project` makes, and the files behind it. No fixture file then falls in the window of 100 milliseconds or of two seconds. The tests of the window, such as `an_edit_to_an_unobserved_exact_file_during_startup_rebuilds_after_readiness` in `crates/mokly-cli/tests/serve_js/startup_edit_tests.rs`, write their file after the start, so B does not change them. B does not reach the Serve tests that start Serve with their own code. Effort: Small.
  - **C.** Give each Serve test that waits after a step a wait for content that only its own rebuild gives, as the fixed test does. It changes each such caller of `Serve::ready` and `wait_line`, and a new test can still wait for any revision. Effort: Medium.
  - **E.** B, and the same step in each Serve test that starts Serve with its own code, through one helper in `crates/mokly-test-support` for the Rust tests and one in `tests/helpers` for the Node and browser tests. It reaches the tests that B does not reach. Nobody has seen the extra rebuild in them, and each of them that tests the window must keep the times of its files. Effort: Medium.
  - **D.** Let Serve compare an exact input with the file that the preparation read, not with a time window, so that an unchanged file never rebuilds. It changes a decision in force of `docs/protocol/mokly-watch.md`, which rejected content digests because the core and the sidecar read the files and no one record holds every digest. Effort: Large.
- **Left out:**
  - A sleep before the start or before the edit, or a longer wait: the `testing` skill forbids them, and they hide the source.
  - A wider or a narrower window in Serve: a wider window rebuilds more often, and a narrower one misses writes that carry times from a coarse clock, as the rule says.
- **Wider fix:** E. It gives the fixture of every Serve test old file times, while C keeps the case and depends on each test. B is the part of E that reaches the tests under `crates/mokly-cli/tests/serve_js`, with one change in their shared helpers.
- **Previous examples:**
  - The first case came with the window itself. Commit `140bb0ef8` of PR #222, on 2026-10-28, added the replay of an exact input after the start. In that PR, a window of two seconds replayed four fixture sources that `tests/browser/large_watch.spec.ts` wrote just before the start. The extra rebuild at readiness made `/static/assets/mark.svg` answer 404. The decision D9 of that PR narrowed the window to 100 milliseconds, or 2 seconds for a file time with no part below a second.
  - `external_css_only_package_style_edit_publishes_the_new_stylesheet` in `crates/mokly-cli/tests/serve_js/stylesheet_resolution_tests.rs` already sets the time of its installed package files to `SystemTime::UNIX_EPOCH` before Serve starts, at `:101-108`. That is B for one test.
  - The test `vite_rebuild_evaluates_an_edited_native_child_behind_an_unchanged_entry` failed with the panic at `watch_tests.rs:106:5` and `>Before</h1>` in the document six times:
    - once in the macOS native job of CI run 46049698026, job 140677731144, at commit `7e220ad49`, on 2026-11-27. One rerun of the failed jobs passed.
    - once each in local gates on Linux: on 2026-12-01 at `33cd4cec3`, on 2026-12-03 in a merge of `1a86f5182`, and on 2026-12-04 at `edf331ba4`.
    - twice in the macOS native job of CI run 47624431637 on 2026-12-06, at `d2d2b1423`. The second failure was the one rerun of the failed job.
- **Related:**
  - `plans/follow-ups/flaky-serve-build-state-rebuild-wait-macos.md`: the same suspected cause in `crates/mokly-cli/tests/serve_build_state_tests.rs`, whose `start` writes its fixture just before Serve starts. A fix of the fixture here can serve both tests. Neither item waits for the other.
  - `plans/follow-ups/installed-module-watch-paths.md`: the same Serve test and the same manifest. Its option E adds watch-only Vite cases that edit right after the first wait. Until B here lands, each such case must wait for the text `After`.
  - `plans/follow-ups/serve-ignored-file-test-rebuild-wait.md`: a weak link, the same helper file `crates/mokly-cli/tests/serve_js/support.rs`. B here changes the fixture of that test too. That test has no package roots, and nobody checked whether it gets this rebuild.
  - `plans/follow-ups/watch-resource-attach-gap.md`: a weak link, the same function `changed` at `crates/mokly-cli/src/serve_watch_files.rs:55`. Its option B reuses the margins of the time window, which option D here replaces with a comparison of the files.
  - `plans/follow-ups/authored-asset-generation-race.md`: the same extra rebuild at the start. That item records the 404 for `/static/assets/mark.svg` of `tests/browser/large_watch.spec.ts`, which the extra rebuild of PR #222 exposed. A test fixture with old file times here removes that rebuild from a test, but not the race of the generations there.
- **Recommendation:** B. One change in the shared helpers removes the extra rebuild from each test under `crates/mokly-cli/tests/serve_js`, where the runs show it, and the rule of the product stays as `docs/protocol/mokly-watch.md` states it. E best protects the codebase, but nobody has seen the extra rebuild in the tests that only E reaches.
- **Action:** fix after merge, apply B, because it changes the shared helpers of the tests under `crates/mokly-cli/tests/serve_js`, outside the work of the branch that found it, no test fails today, and no run shows the extra rebuild in the tests that only E reaches.
