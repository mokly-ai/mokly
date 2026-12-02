# Prepare Uncaptured Comparison Views On The Render Workers

Status: Active. On branch `calummoore/conductive-compare-views-in-parallel-3fub`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says. The performance orchestrator answered item 1 on 2026-12-02.

A `build` or a `publish` with Changes compares each paired view of the base and the head in the `review.compare-views` phase. Each side capture keeps the views that fit its 256 MiB bound. A view that no capture kept, and that the render cache does not hold, renders again in this phase. Today the one calling thread reads such a view in the ordered pass, after every earlier view: the base document, the head document, the base closure, and the head closure. So the phase keeps about one CPU and one sidecar busy.

This change lets a comparison worker prepare such a view ahead of the ordered pass in `build` and `publish`, inside the existing window of twice the worker count. At most half of the sidecar capacity reads each side at one time, so that base and head renders keep their own sidecars. The ordered pass still consumes the views in entry and view order, so the result, the warning order, and the work counts stay as they are. Serve keeps the ordered reads. The change also keeps only the instance links of each view's usage until the end of the phase, in place of a full copy, so that four busy sidecars do not raise the peak memory of the build. It changes no protocol doc, the render store, the captures, the projection files, `DocumentComparison`, or the snapshot capture.

Contract owners:

- The [mokly-compare README](../crates/mokly-compare/README.md). No protocol doc states the read order of the comparison. The [comparison serving contract](../docs/protocol/mokly-comparison-serving.md) owns the capture bounds, which do not change.

## Measurements

Conductive pull request #709 (head `fa86dd8b1`, base `9d94cdcc`), full catalogue, `mokly build --base 9d94cdcc --debug-timings`, release cores of `main` at `41d89192c` and of a throwaway prototype of this plan, 4 vCPU workspace machine, 2026-12-02. The evidence is under `.context/compare-views/`.

- Each capture keeps 986 of 6,868 views. Its 256 MiB charge holds 58 MB of compressed documents. Closure and metadata charges take the rest.
- On `main`, `review.compare-views` took 441 s of a 1,431 s build: views 6,868, unchanged 6,868, changed 0, admitted views 986. The view loop is the whole phase. The work after the loop takes about 1 s. A `perf` recording added load for 90 s of the phase.
- Views 1 to 4,000 took 13 s, because a capture or the render cache held them. Views 4,000 to 6,868 took 427 s, about 150 ms each. Each of these renders both sides again: 4 `render.document` and 2 sidecar `render.fragment` spans, 10 to 200 ms each, one view at a time. Their document keys differ between the sides, so the equal-key proof gains nothing for them.
- A `perf` sample of the phase: the core's calling thread 32% of the samples (HTML parsing of sidecar output, cache compression, comparison), the sidecars 56%, the four render workers 4%.
- Memory on `main`: the core grows from 1.87 GB to 3.16 GB in the phase. The comparison keeps a full copy of the usage of both sides of every view until the end of the phase. The published head usage alone is 348 MB of JSON with 306,542 instances. The only reader, the affected-consumer collection, reads three fields of each instance. The whole-build peak of core and sidecar memory was 5,328 MiB in the timed run and 6,045 MiB in an untimed run, both in the output stage.
- Prototype 1, workers without a side bound: the sidecar pool restarted a sidecar 464 times in 5 minutes to switch it between the base root and the head root. The phase was slower than on `main`. A full pool takes an idle sidecar of the other root when no sidecar of the request's root is idle.
- Prototype 2, workers with a side bound of 2 for each side: the phase took 145 s, with equal counts, 8 root switches in the whole build, render concurrency 1.95 (0.74 on `main`), and CPU 70% to 93% busy. The core stayed at 1.9 to 2.0 GB through the phase. The sidecars used 2.6 to 3.7 GB, and core plus sidecars peaked at 5,683 MiB in the phase.

## Decisions

### 1. Uncaptured views render one at a time

- **Severity:** High. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-compare/src/comparison_preparation.rs:157`, `crates/mokly-compare/src/comparison_pipeline.rs:55`, `crates/mokly-compare/src/comparison_slots.rs:119`.
- **Terms:**
  - **Ordered pass:** the calling thread of the comparison, which completes each view in entry and view order.
  - **Uncaptured view:** a view with a base route whose base input no capture kept, so its documents and closures come from the side sources.
  - **Source failure channel:** the first fatal Git read failure of the base side, which classification reports in place of the comparison result.
  - **Root switch:** a restart of an idle sidecar so that it serves the other source root: the base checkout or the working tree.
- **Background:** The comparison prepares each view on a worker, in a window of twice the worker count, and the ordered pass consumes the prepared views. A worker makes no base source read: for an uncaptured view it returns a deferred input, and the ordered pass reads both documents and both closures. On 2026-11-16 a workspace call in pull request #296 chose this deferral to keep the source error order and the foreground capacity of Serve. In Serve, base sidecar calls wait at an admission gate while a foreground request is active, and the render workers also serve foreground renders. Each sidecar serves one source root.
- **Problem:** In a build, the ordered pass renders each uncaptured view's two documents one after the other. On Conductive #709 this is 2,868 views and about 427 s of a 441 s phase, with one sidecar busy.
- **Impact if no action:** The phase stays at about 450 s untimed on the production template, a sixth of the build, with three of four CPUs idle.
- **Root question:** How does a build or a publish compare the views that no capture kept, with the sidecars busy and without repeated renders, within the output and memory rules?
- **Options:**
  - **A.** A worker of `build` and `publish` prepares an uncaptured view, with the same reads in the same order as the ordered pass. At most half of the sidecar capacity reads each side at one time, so that the pool needs no root switch. Serve keeps the ordered pass, because its render workers serve foreground requests. A kept view whose restore fails keeps its ordered fallback. The ordered pass still returns the error of the first view in order. One edge changes: a worker can read a later view in the window before an earlier view fails. Then a later fatal base read failure, a cancelled Git read included, can reach the source failure channel and replace the earlier error, and a restore failure of a later head view can log. Each such read already passed once in the base capture, which reads in a parallel window with the same channel. Prototype 2 measured 441 s to 145 s. Effort: Medium.
  - **B.** As A, and the speculative base reads do not write the source failure channel. A worker failure makes the ordered pass read the view again and record the failure in view order. This needs a per-read mark in the Git source tree, also on reads that other workers run for the same view. Effort: Large.
  - **C.** Workers prepare only the head side of an uncaptured view ahead of the ordered pass. The ordered pass reads the base document and closure, and takes the head results in priority order. Base reads stay exactly as today. About half of the render work stays serial. Effort: Medium.
  - **D.** As A, in Serve too. Base renders that wait at the Serve admission gate then hold render workers that a foreground request needs. The item `plans/follow-ups/background-base-render-pool.md` records the same risk for kept-base reads. Effort: Medium.
  - **E.** As A, and an unchanged view skips its base render. The base capture keeps the 32-byte codec identity of each view that it drops. A worker renders the head document and computes its identity. Equal identities send the view to the existing equal-document path, with a base closure walk over that document on the base side. The walk needs a new `mokly-graph` method. On Conductive #709 this removes half of the renders of the phase. Effort: Large.
  - **F.** Keep the usage metadata and the closure of each kept view encoded and compressed, as the document already is, so that each capture keeps more of its views and fewer render again. It needs new codecs in `mokly-graph` and a breakdown of the charge first. Effort: Large.
  - **G.** Write each view that a capture encodes but cannot keep to a temporary file of the build, and restore it as a kept view. No uncaptured view then renders again, in the comparison or the output. It needs a protocol decision, because the serving contract says that such a view comes from its source. The render store of workspace 449 (`plans/remote-render-cache.md` on its branch) takes this approach for the whole build. Effort: Large.
  - **H.** Compare each view at its turn in the base capture window, while the window holds the rendered base input. The pairing must then run before the base capture, but it reads rendered move candidates, and base validation failures must still win over comparison failures. Effort: Large.
- **Left out:** Cheaper ordered reads, such as one closure walk per side, because the sidecar renders and the HTML parsing take most of the 150 ms of a view. A larger render cache or capture bound, because the protocol rejected a larger render cache and the extra memory breaks the memory rule; its form at the same bound is F. Whole-view concurrency in the ordered pass, because A is better on every point: the ordered work is about 3 ms of a view, and concurrency there changes the memo and CSS work counts.
- **Wider fix:** G, for any catalogue size. Workspace 449 owns that approach, so this plan records no follow-up item for it.
- **Previous examples:** Pull request #296 moved captured views to the workers and kept uncaptured views ordered.
- **Recommendation:** A. Prototype 2 cuts the phase by two thirds inside `crates/mokly-compare`, and the only change is which failure a build reports when two views in one window fail. E is the next step for unchanged views, and it needs a `mokly-graph` change, so this plan records it as a follow-up item.
- **Action:** ask the user, because it overrides the ordered deferral of uncaptured base reads, a tested behaviour on `origin/main`.
- **Decision:** 2026-12-02, the performance orchestrator, under Cal's performance delegation: **A**. Reason: the ordered deferral came from a workspace call in pull request #296, not from a user decision or a protocol requirement, and the changed edge matches what the parallel window of the base capture already does with the same channel. Conditions:
  - Serve keeps the ordered pass. The existing Serve tests stay unchanged, and one test shows that the Serve reuse attempt passes the ordered policy.
  - The plan and the pull request description state the error edge. A test pins the new rule: the returned error is still the first view's in order, and a later fatal base read can reach the source failure channel. An existing test changes only where it asserts the old deferral, and the pull request description names each such test.
  - The Changes output and every written file stay byte-identical to `main` on Conductive #709, on `examples/basic`, and on one Conductive pull request in which some views change.
  - The report gives the whole-build peak memory and the lowest MemAvailable of the prototype 2 run. The E2B check of the orchestrator applies the memory rules.
  - Option E becomes a follow-up item.
  - The orchestrator accepted the four design calls below.

## Design Calls

- 2026-12-02, my call: the read policy is an explicit value. `Engine::compare_prepared`, which serves `build` and `publish`, passes worker preparation. The Serve reuse attempt passes the ordered pass. Reason: the policy follows from who else uses the render workers, and both callers already sit on different paths. Test callers of `Engine::compare_prepared` in other crates get worker preparation too.
- 2026-12-02, my call: the side bound is half of `capture_parallelism()`, the smaller of the worker count and the sidecar capacity, and at least one. Reason: each view renders one base and one head document, so equal halves keep both roots busy, and the pool then needs no root switch. Prototype 1 showed the thrash without it.
- 2026-12-02, my call: each view's usage stays as its instance links (instance key, component id, and parent instance key, in usage order, for ready usage only) until affected-consumer collection, in place of a clone of the whole usage. Reason: the collection reads only these fields, and the full copies were most of the core growth in the phase. The affected consumers and the lookup count stay equal. Prototype 2 kept the core at about 2.0 GB in the phase.
- 2026-12-02, my call: the side bound covers the reads of uncaptured base views only. Added views and views with a kept base input keep the scheduling that they had before. A thread that already holds a read permit runs a nested read without waiting for another. Reason: a blocking Rayon wait inside a bounded read can run another comparison task on the same thread, and a wait for a permit there deadlocks. The implementor saw this deadlock in a test whose sides use two Rayon pools.
- 2026-12-02, my call: the window stays at twice the worker count, the bound of the graph. Reason: it is the bound of the captured views today. A slot holds two documents, two match trees, and the material comparison, and prototype 2 measured the memory with it.

## Milestone 1: Documentation

Depends on: none

No protocol doc changes, because no protocol doc states the read order of the comparison.

- [x] Update the comparison section of `crates/mokly-compare/README.md` and the doc comment of `ViewPreparation::retained`: in `build` and `publish` a worker prepares an uncaptured view under the side bound, and in Serve the ordered pass reads it.

## Milestone 2: Worker Preparation Of Uncaptured Views

Depends on: 1, and the answer to item 1.

- [x] Write the red tests first, in `crates/mokly-compare/src/_tests_/scheduling/`: under worker preparation an uncaptured view reads its documents on a worker, no more than the side bound of reads of one side run at once, and the error edge: the returned error is still the first view's in order, and a later view's fatal base read can reach the source failure channel.
- [x] Add one test that shows that the Serve reuse attempt passes the ordered policy.
- [x] Add the read policy and the side bound to `comparison.rs`, `comparison_views.rs`, `comparison_slots.rs`, `comparison_preparation.rs`, `comparison_resources.rs`, and `rendered_moves.rs`.
- [x] Run the tests of the ordered deferral, `base_reader_tests.rs`, and `trace_tests.rs` through the Serve policy, with their assertions unchanged. Change an existing test only where it asserts the old deferral, and record its name for the pull request description.
- [x] Add the policy to the real-pool and sequential equality test, so that both policies give equal results, warnings, work counts, and affected lookups.

## Milestone 3: Compact Retained Usage

Depends on: none

- [x] Keep the instance links of each view side in `UsageView`, in `comparison_views.rs`, `comparison_consumer.rs` (its usage block only), `reuse_usage.rs`, and `affected.rs`.

## Milestone 4: Verification, Commit, Review, And Pull Request

Depends on: 2, 3

- [x] Compare the full Conductive #709 output and the `examples/basic` output with `main`, byte for byte, with the warnings and the diagnostics. Do the same for one Conductive pull request in which some views change, made by a small mockup edit.
- [x] Run untimed Conductive builds of the branch and of `main` in pairs, with the memory limits and a 1 s memory sampler. Record the time, the peak memory, the lowest MemAvailable, and the swap.
- [x] Run the targeted tests, the repository suite, and the complete gate of `AGENTS.md`. Every Mokly suite and `cloud-fixtures` passed. The other cloud suites need `terraform` and `helm`, which this machine lacks, so Required CI runs them.
- [x] Commit with Conventional Commits, push, and send the SHA to the performance orchestrator.
- [x] Record option E of item 1 as a follow-up item under `plans/follow-ups/`.
- [x] Review the complete local diff against `origin/main` with the `implementation-review` skill after the push. Report the findings, then apply the fix rule: fix the `fix now` findings, record follow-up items under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request. Its description gives the decisions and the design calls of this plan with their dates, a permalink to this plan, and the follow-up items that the change adds. Wait for CI. Send the link and the SHA to the performance orchestrator. Do not merge.
