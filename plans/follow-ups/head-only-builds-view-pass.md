# Head-only builds still run the old stage order

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from branch `calummoore/screen-capture-optimization-dtjg`: Milestone 5 and the open TODO of Milestone 2 that waited for decision 4 of its plan `plans/per-view-build-pass.md`, which the pull request of that branch deletes.
- **Location:** `crates/mokly-cli/src/build_prepare.rs:90` and `:131-136`, the head capture of a build with `--no-changes`. `crates/mokly-cli/src/build_changes.rs:76-80`, the head capture of a build whose base preparation makes Changes unavailable. `crates/mokly-static/src/assembly_views.rs:25-135`, the page writes that read each view again. `crates/mokly-cli/src/render_counts.rs:13-80` and `:97-105`, the capture observers and `CountedComparison::capture_head`. `crates/mokly-compare/src/base_render.rs:184` and `:222-224`, `crates/mokly-compare/src/comparison_types.rs:126-127`, and `crates/mokly-cli/src/changes_runtime.rs:151-153`, the other `capture_head` methods. `crates/mokly-compare/src/capture_weight.rs:12` and `crates/mokly-compare/src/comparison_capture.rs:48`, the head capture bound. `crates/mokly-cli/src/static_build.rs:191-194`, `:207`, and `:245-266`, the idle sidecar release, the publication timestamp, and the output protection. `docs/protocol/mokly-build-pass.md:14-17` and `:34-36`, `docs/protocol/mokly-comparison-capture.md:5-18` and `:34-38`, and `docs/protocol/mokly-export.md:130-131` and `:139-140`.
- **Reason:** The work waits for Cal's answer to `plans/follow-ups/head-capture-overflow-renders-twice.md`, and only its option C needs this work.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **View pass:** the flow of a `mokly build` or `mokly publish` with Changes since 2026-12-03, under `docs/protocol/mokly-build-pass.md`. Each view goes through its head read, its base read, its comparison, and its writes in a sliding window.
  - **Head-only build:** a `build` or `publish` without a comparison: `--no-changes`, a default-branch build of Mokly Cloud, or a build whose base preparation makes Changes unavailable. No configuration setting turns Changes off.
  - **Head capture:** the in-memory store of the head side's rendered views, at most 256 MiB, that a head-only build fills before it writes. A view that does not fit renders again when the page writes read it.
  - **Assembly:** the step after the head capture that writes every output file to the private stage, which installation then renames into the output directory.
  - **Strict check:** with `--strict`, a counted build warning fails the build.
- **Background:**
  - Cal is the maintainer of Mokly, `calummoore` on GitHub, who decides the performance work and its open decisions. The performance orchestrator is the agent session that runs the official performance checks and merges for Cal.
  - A head-only build renders every view into the head capture before it writes. A view that does not fit renders again when the page writes read it. Before the view pass, a cold `mokly build --base 9d94cdcc` of Conductive pull request #709 kept 6,651 of its 6,868 head views in its head capture, so 217 did not fit, and its page writes rendered 152 views a second time. A head-only build fills its head capture by the same rule. Conductive is the repository `Firna-AI/conductive`, a large Mokly catalogue that the team uses to measure build time.
  - Cal chose the view pass for builds with Changes on 2026-12-03, with the words "D - make sure to test with E2B on the conductive repo". That choice names pull request builds. Its text does not name head-only builds.
  - Mokly Cloud builds a project's default branch without Changes: a push build passes `--no-changes` to `mokly publish`, at `crates/mkc-build-sandbox/src/publish.rs:75-80`.
  - A build with `--base` whose base preparation makes Changes unavailable also captures the head and follows the head-only assembly flow, at `crates/mokly-cli/src/build_changes.rs:76-80`, under `docs/protocol/mokly-build-pass.md:34-36`. So the head capture can go only when that path runs the head-only pass too.
  - The protocol pages keep today's rules for head-only builds until Cal answers: the head capture, and a strict check before any write.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md` asks how head-only builds render each view once. Its option C lets them use the view pass with no base side, and it recommends C. This item holds the work of that option C. Under its option A, B, or D, drop this item.
  - The design of the head-only pass, from the plan of the view pass on 2026-12-03:
    - A head-only build runs the configuration, the output admission, and the input capture. Then it runs the head preparation, the view pass over every view with no base side, and the closing work.
    - The pass walks the views in route order. Each read validates its view and keeps the facts that the closing validation needs. The writes of a view are its head page with its usage in its detail.
    - The closing work runs the closing head validation, the strict check, the remaining writes, the input check, and installation. The closing head validation reports the failures of every view in route order, and it runs the cross-view anchor check and the closure name check, as the capture does today.
    - A head failure stops the writes. The pass still reads and validates every other head view, so the build reports every head failure in route order, as today.
    - The strict check runs after the pass and before installation. A failure abandons the private stage, so the output directory and the published catalogue stay unchanged.
    - Head-only builds keep their threads and their window of twice the worker count. The pass of a Changes build runs its own threads, under a decision of the performance orchestrator for Cal on 2026-12-03.
    - A new method of the `Comparison` or `RenderGeneration` trait for the pass has no default body, so that every decorator, such as `CountedComparison`, must forward it. A decorator then cannot drop a limit or a count without a compile error.
  - The output protection is `ProtectedStage::protect`, at `crates/mokly-cli/src/static_build.rs:194` and `:245-255`. A Changes build takes it through `PassStage::open`, at `:264-266`, before the first stage write of its pass. The publication timestamp is `exported_at`, at `:207`, which the build sets after the pass.
  - The idle sidecar release: on 2026-12-03 the performance orchestrator approved `Pool::release_idle` for Cal, on the condition that Serve and head-only builds never call it. The build calls it when its preparation returns pass views, at `crates/mokly-cli/src/static_build.rs:191-192`. So a head-only pass that returns views would call it. Keep the condition, or bring the change to Cal.
  - The replaced way: the head capture gives way to the window of the view pass. Its consumers are the `capture_head` methods of `ChangesService`, `Changes`, `PhasedChanges`, `Comparison`, `CountedComparison`, and the build, `CaptureSide::Head`, `DEFAULT_HEAD_CAPTURE_BYTES`, the capture observers of `crates/mokly-cli/src/render_counts.rs`, and the tests that refer to them. Serve keeps its base capture.
  - Head-only builds keep `Rendering catalogue` with its count, and `Writing static output`. The capture observers feed that count today, so the pass must feed it once they go.
  - A head-only build emits its head `review.capture-side` span today, and `tests/static_capture_timing.test.ts:9-55` asserts it. Options A, B, and D of `plans/follow-ups/view-pass-timing-records.md` name the records of a head-only pass, and its option C names none. Until Cal answers that item, the pass keeps the span names of today where the work still exists, as the pass of Changes builds did.
  - On 2026-12-04 the open branch `calummoore/remote-cache-feature-jkjb` reads and offers render store documents through the captures, in `crates/mokly-compare/src/comparison_capture.rs`, `crates/mokly-graph/src/collection_jobs.rs`, and `crates/mokly-cli/src/static_setup.rs`. The per-view pass work agreed on 2026-12-03 that a pass keeps those reads and offers for each view, and that the branch that lands second moves them.
  - E2B is the sandbox service of Mokly Cloud builds, and `mokly-build-v11` is its build template, with 4 vCPU and 8 GiB. The proofs of the view pass on 2026-12-03 built a release core of each commit, installed the npm packages of the same version into a checkout of Conductive at `fa86dd8b1` after `npm ci`, ran each build with a fresh `XDG_CACHE_HOME` in one sandbox, and compared the output trees with `diff -r`. They counted the sidecar renders as the `render.fragment` end records of a `--debug-timings` build. No harness for these runs is in the repository.
  - My call of 2026-12-04: the work proves its output as the pass of Changes builds did, because Cal asked for tests of the pass on Conductive with E2B.
- **Problem:** Changes builds and head-only builds run two flows. Head-only builds still render each view into the head capture before they write, and a view that the capture drops renders a second time, 152 views on #709 before the view pass.
- **Impact if no action:** The build code keeps two flows and the head capture code. The default-branch builds of Mokly Cloud keep the second renders and miss the gain of the pass.
- **Root question:** How do head-only builds move to the view pass, so that they render and write each view once, with memory that does not grow with the catalogue?
- **Options:**
  - **A.** Run head-only builds through the view pass with no base side, in one branch, in the order below. Cost: every head-only build changes its order, so a head failure, a strict failure, or an interrupt now meets a stage that holds pass writes, and the default-branch builds of Mokly Cloud change their flow. Effort: Medium.
    1. Docs: state the rules of head-only builds in `docs/protocol/mokly-build-pass.md`, its rule for an unavailable base at `:34-36` included, in the capture contract `docs/protocol/mokly-comparison-capture.md`, in the strict rule of `docs/protocol/mokly-export.md:130-131`, and in the output window of `:139-140`. Update `docs/architecture/rust-core-builds.md`.
    2. Write the failing tests first: the event order with stage writes during the pass, the strict failure that abandons the stage, the report of every head failure in route order, and the protection of the output before the first stage write.
    3. Run the head-only pass: the head window, the per-view validation and writes, the closing validation, the strict check, and the remaining writes. Send a build whose base preparation makes Changes unavailable through the same pass.
    4. Move the output protection before the first stage write. Keep the publication timestamp late.
    5. Keep the progress lines of head-only builds.
    6. Move the tests that assert the old head-only order, with every assertion.
    7. Delete the head capture and the capture observers of `crates/mokly-cli/src/render_counts.rs`, with each consumer of the replaced way. Run the deletion audit of the `git-commit` skill.
    8. Update the READMEs whose entry points change.
    9. Run the targeted tests of `mokly-cli` and `mokly-static`, and the Node tests of the static build.
    10. Prove the output of `examples/basic` with `--no-changes --strict`, and of Conductive #709 at `fa86dd8b1` with `--no-changes` on E2B, byte-identical to `main`. Count the sidecar renders of the #709 build.
- **Left out:**
  - Today's order with the head capture, a private disk store for the views that the capture drops, and the render store: options A, B, and D of the decision item hold them.
  - The approaches to the question itself: the decision item holds them. This item holds only the work of its option C.
- **Wider fix:** None. The decision item names the wider fix of this class.
- **Previous examples:** Commit `a7806bbf8` of 2026-12-03, which moved Changes builds off both captures and into the view pass.
- **Related:**
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the decision item of this work. The work waits for its answer, and only its option C needs the work.
  - `plans/follow-ups/view-pass-timing-records.md`: options A, B, and D there name the records of a head-only pass, so the records of step 3 follow its answer.
  - `plans/follow-ups/view-pass-progress-and-timings.md`: the same lines. That work changes the lines of Changes builds and keeps the lines of head-only builds that step 5 keeps.
  - `plans/follow-ups/view-pass-cloud-build-time.md`: after this work, the push builds of the default branch run the view pass too, and a later push build measures that gain.
  - `plans/follow-ups/view-pass-end-peak-memory.md`: the same call. It cites the idle sidecar release at `crates/mokly-cli/src/static_build.rs:191-193`, which a head-only pass reaches.
  - `plans/follow-ups/view-pass-progress-lines.md`: the same count. Each option there sets the count rule of a pass, which the head-only pass of step 3 also feeds once the capture observers go.
  - `plans/follow-ups/pass-holds-head-usage-until-closing.md`: the same writes. Its option B fills the usage of each detail view as the view pass stages the page, which the head-only pass of step 3 can reuse in place of a usage map.
  - `plans/follow-ups/page-write-window-head-of-line.md`: the same code. Its page-write window at `crates/mokly-static/src/assembly_views.rs:45` reads the views that the head capture drops, and step 3 replaces that read in head-only builds.
  - `plans/follow-ups/ordered-results-helper.md` and `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: the same code. They change the result store and the job skips of the assembly reads, which step 3 removes from head-only builds.
  - `plans/follow-ups/asset-copies-retain-payloads.md`: the same code. It uses `assembly.rs` and the stage writer, which step 3 moves into the pass.
  - `plans/follow-ups/cancelled-capture-advances-render-count.md` and `plans/follow-ups/capture-totals-use-extra-handoff.md`: the same code. Both fix the capture observers and `CaptureCounts` of `crates/mokly-cli/src/render_counts.rs`, which step 7 deletes.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`, `plans/follow-ups/input-failures-discard-warnings.md`, and `plans/follow-ups/stream-forwarders-untested.md`: the same code. They name `capture_head`, its error paths, and the stream forward of the captured generation, which step 7 deletes.
  - `plans/follow-ups/terminal-interrupt-names-no-restores.md`: the same code. Its queued restores of the head capture, at `crates/mokly-static/src/assembly_views.rs:80-90`, go with step 7.
  - `plans/follow-ups/capture-summary-charge-skips-block-rounding.md`: the same file. It changes `crates/mokly-compare/src/capture_weight.rs`, which step 7 changes.
  - `plans/follow-ups/capture-encode-span-omits-packing.md` and `plans/follow-ups/timings-table-omits-capture-stages.md`: the same spans. They rely on the head capture spans of head-only builds and on `tests/static_capture_timing.test.ts`, which step 6 moves.
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: the same builds. It measures the `output.stage` span of head-only builds, whose work this item moves into the pass.
  - `plans/follow-ups/idle-release-loses-stop-control.md`: the same release. Its fix changes `Pool::release_idle`, which a head-only pass reaches and must not call under the decision of 2026-12-03.
- **Recommendation:** A. It reuses the pass of Changes builds, deletes the head capture, and gives the default-branch builds of Mokly Cloud the same gain.
- **Action:** ask the user, because the work depends on the open item `plans/follow-ups/head-capture-overflow-renders-twice.md`, and only its option C needs this work.
