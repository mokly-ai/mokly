# Page Writes At Full CPU

Status: Active. On branch `calummoore/conductive-page-writes-at-full-cpu-998a`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

`mokly build` and `mokly publish` with Changes spend a long time in
`output.stage` before the snapshot capture (`review.capture`) starts. On the
production build template, for the Conductive pull request #709 catalogue,
this part took about 496 s of a 2,539 s timed build, with about 1.4 sidecar
renders in flight on 4 CPUs. The goal of the performance effort is a cloud
pull-request build of that catalogue in under 5 minutes. The goal of this
change is a whole build at least 90 s shorter on the mean of three
interleaved untimed pairs on the template, with every pair shorter, the same
output bytes, and the memory rules below.

The measured cause is not the page write itself. Only a third of the part
is the parallel page-write stream. Two thirds is a serial loop after it:
`comparison_details::current` projects the workspace of every entry detail,
and that projection reads the usage of each base view one at a time on the
calling thread. A base view that the base capture did not keep renders again
for that read. The change runs these per-detail projections on the render
workers in parallel and applies their results in path order. It keeps the
page-write window and changes no protocol doc.

The change does not cover the snapshot capture (`review.capture`), which
workspace 443 owns, a disk or remote render store, which workspace 449
owns, or the projection code under `crates/mokly-compare/src/projection_*.rs`,
which workspace 435/460 owns. It uses the public `WorkspaceProjection` API of
that code without a change.

Contract owners:

- The [static build](../docs/protocol/mokly-export.md), output transaction
  section, which bounds assembly memory.
- The [base and head capture](../docs/protocol/mokly-comparison-serving.md#base-and-head-capture)
  section, which defines the page-write window.
- The [`mokly-static` README](../crates/mokly-static/README.md).

## Terms

- **Page-write stream:** `assembly_views::write` in
  `crates/mokly-static/src/assembly_views.rs`. It renders the head views that
  the head capture did not keep on the render workers, through a window of
  twice the worker count, and writes them in route order.
- **Workspace projection:** `projection_workspace::apply` in
  `crates/mokly-compare/src/projection_workspace.rs`. It sets the comparison
  fields of each entry detail's workspace, such as `inputChanges`.
- **Base usage read:** `result.before.comparison_usage(route)` in
  `crates/mokly-compare/src/projection_inputs.rs`. It returns the usage of one
  base view. A base view outside the base capture renders for it.
- **Render workers:** the command's Rayon pool, one thread for each logical
  CPU, in `crates/mokly-cli/src/render_runtime.rs`.

## Measurement

Baseline, 2026-12-02, on a 4 vCPU, 7.9 GB workspace machine, main at
`41d89192c`, `mokly build --config mokly.config.json --base 9d94cdcc
--debug-timings` for Conductive at `fa86dd8b1`, in a systemd unit with
`MemoryMax=6800M` and `MemorySwapMax=1500M`. Memory admission let 3 sidecars
run on this machine. Each side has 6,868 views, and each capture kept 986.

| Part of `output.stage` before `review.capture` | Time    | Renders          | In flight                        |
| ---------------------------------------------- | ------- | ---------------- | -------------------------------- |
| Page-write stream                              | 99.9 s  | 5,882 head views | 3.3 documents, 2.7 sidecar calls |
| Workspace projection (serial base usage reads) | 201.5 s | 5,882 base views | 1.0 document, 0.8 sidecar calls  |
| Resources and public files                     | 0.5 s   | none             | none                             |

Evidence for the limiters:

- The calling thread of the stream was idle: 0.04 CPU. It waited for the
  oldest view in 99% of its blocked switches. So the ordered write and the
  writer-side work per page do not limit the stream.
- The render workers used about 0.1 CPU each and blocked on the sidecars:
  for a reply, or for a free sidecar. Core-side work per page does not limit
  it.
- A replay of the measured render times through the stream model gives 96 s
  with the window of 8 and 82 s with no window limit. So the window costs
  about 15% of the stream, and less when the sidecars are full.
- During the serial projection, the machine was 33% busy, and the 3
  sidecars used 0.84 CPU together.

Logs, profiles, and scripts are under `.context/page-writes/` of the
workspace.

## Design

Each design call below is my call, made on 2026-12-02 under the decision
test of the `decisions-and-findings` skill. A fresh options check of the
`implementation-review` skill checked both calls on 2026-12-02. It kept both
recommendations, added options E to H to call 1 and option D to call 2, and
corrected two wider-fix lines. Its report is under
`.context/page-writes/options-check/` of the workspace.

### 1. The serial base usage reads of the workspace projection

- **Severity:** High. **Effort:** Small.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-static/src/comparison_details.rs:17`.
- **Background:** After the page-write stream, assembly applies the
  comparison evidence and then the workspace projection to every entry
  detail. The projection walks the details in path order on the calling
  thread. For each paired view whose head usage is ready, it reads the usage
  of the base view, to list the props that changed. Each such read of a view
  outside the base capture composes the base document through a sidecar.
- **Problem:** The 5,882 base usage reads render one at a time. They take two
  thirds of the part, with one CPU of four in use.
- **Impact if no action:** Every large pull-request build and publish keeps a
  serial phase that grows with the number of views that the base capture
  drops.
- **Root question:** How does static output get the base props that
  `inputChanges` compares for each paired view, without rendering the base
  views again one at a time?
- **Options:**
  - **A.** Run the per-detail projection of `WorkspaceProjection::workspace`
    as indexed tasks on the render workers, through
    `RenderGeneration::schedule_comparison_tasks`. Each detail's workspace
    moves into its own slot first. Each task projects one detail from a
    read-only list of paths and details in path order. Assembly then applies
    the results in path order and returns the error of the lowest failed
    index. A task skips when the command is cancelled or when a task of an
    earlier path failed. `comparison_details.rs`, its call site in
    `assembly.rs`, and their tests change. Each worker holds the base
    document that it reads, and a second one while a link check renders a
    link destination that neither the link result store nor the render cache
    holds. The serial loop could hold the same two on its one thread. The
    sidecars do the work that the stream phase already did. Effort: Small.
  - **B.** Read every needed base usage in parallel first, keep the usages,
    and give the projection a copy of the result whose base generation
    serves them. Every field of `ComparisonResult` is `Clone`, so this needs
    no projection change, but the copy and the kept usages cost memory. It
    renders the same views as A. Effort: Medium.
  - **C.** Keep the usage of every base view at the base capture or at the
    view comparison, so that the projection renders nothing. This removes
    5,882 renders. At the view comparison, both usages are already in memory,
    so the comparison peak does not grow. The usages then stay through
    `output.stage`, where the stream phase peaked only 138 MiB below the
    comparison peak. The base-capture form changes the capture contract of
    `docs/protocol/mokly-comparison-serving.md`. Both forms change
    `mokly-compare` code outside this workspace. Effort: Large.
  - **D.** Read each base usage inside the page-write stream task, right after
    the head render of the same view, and keep the usages for the projection,
    as in B. Mixed head and base renders replace sidecar processes on root
    switches, and the stream then holds more than the rendered views that
    `docs/protocol/mokly-export.md` allows. Effort: Medium.
  - **E.** Compute each paired view's input changes at the view comparison,
    from the two usages that it already holds, and carry them in
    `ComparisonResult`. The projection copies them and reads the base only for
    a view without them. It removes all 5,882 output renders, and Serve's
    reads too. It changes `comparison_consumer.rs`, `comparison_types.rs`,
    and `projection_inputs.rs`, outside this workspace, and needs a parity
    test against the read-based result. Effort: Large.
  - **F.** Skip the base read when no entry-owned instance of the head view
    has a counterpart component, because the loop then skips every instance.
    On the baseline output, 5,630 of 6,868 head views have an entry-owned
    instance of a component, so it skips at most 1,238 reads. It changes
    `projection_inputs.rs` of workspace 435/460. Effort: Small.
  - **G.** Run the base half of the snapshot capture before the projection,
    record the usages that the projection needs, and project from them as in
    B. It changes files and the stage order that workspace 443 owns. Effort:
    Large.
  - **H.** Put the indexed tasks of A into the shared projection, so that
    Serve's Changes publication gains too. It changes a file of workspace
    435/460 and Serve's tests. Effort: Medium.
- **Left out:** Change nothing, because it fails the goal. A larger render
  cache or base capture, because their memory grows with the catalogue and
  `docs/protocol/mokly-comparison-serving.md` rejected the larger cache. A
  usage-only sidecar call, because the JavaScript render is most of the cost.
  Reading the details in reverse path order to reuse render-cache entries,
  because the task scheduler gives no global order, and the baseline window
  had no cache hits: head and base document keys rarely match.
- **Wider fix:** E, because it removes the second render of every base view
  for this read, for Serve too. The render store of workspace 449 also
  removes it, with the snapshot re-renders.
- **Previous examples:** #639, `calummoore/cpu-performance-issue-59gf`,
  2026-12-01, moved the serial second renders of the page writes onto the
  render workers.
- **Recommendation:** A. It moves the whole serial phase onto all workers in
  the files of this workspace, with no protocol change and no new memory
  bound. E is the better end state, and the fallback if the proof pairs fall
  short of the goal.
- **Action:** Design call, apply A. Record E as a follow-up item.

### 2. The page-write window

- **Severity:** Low. **Effort:** Small.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-graph/src/comparison_stream.rs:48` and
  `docs/protocol/mokly-export.md:130`.
- **Background:** The stream starts a new view only after it writes the
  oldest one, because it writes the views in route order. Finished views wait
  in a window of twice the worker count. The head capture instead refills its
  window when any render ends, and its finished views wait within a byte
  bound. The view comparison uses the same ordered stream.
- **Problem:** One slow view stops new starts. The replay above puts the cost
  at about 15% of the stream, 14 s of 100 s, before sidecar contention.
- **Impact if no action:** The stream keeps a small loss on catalogues with
  slow views.
- **Root question:** How does the output keep every sidecar busy while one
  view renders slowly, within the memory bound of assembly?
- **Options:**
  - **A.** Keep the window. No protocol change. Effort: Small.
  - **B.** Schedule the stream through the completion-driven capture window
    of `RenderGeneration::schedule_capture_window`, and let finished views
    wait for their turn within a byte bound, as the head capture does. It
    changes the sentences at `docs/protocol/mokly-export.md:130` and
    `docs/protocol/mokly-comparison-serving.md:164`. Effort: Medium.
  - **C.** Keep the stream, with a larger count window. It changes the same
    sentences, and its memory grows with document size. Effort: Small.
  - **D.** Schedule the page writes through the capture window, and write
    each view as soon as its render ends. The ownership marker and the
    deployment identity sort the files, so the bytes do not change. On a
    failure, admission stops and the lowest failed index returns. No
    finished view waits, so assembly holds fewer views than today. It changes
    the same two sentences and the decision at
    `docs/protocol/mokly-comparison-serving.md:168`. Effort: Medium.
- **Left out:** Moving the frame probe and the digest to the workers, because
  the writer thread is idle and gains nothing. A window counted in sidecars,
  because it keeps the head-of-line block.
- **Wider fix:** B, placed in the shared `comparison_stream::parallel`, because
  the view comparison uses the same ordered window and needs ordered
  consumption. Its loss there is not measured.
- **Previous examples:** None found.
- **Recommendation:** A. The measured loss is small, and call 1 removes the
  larger cost without a protocol change.
- **Action:** Design call, apply A. Record D as a follow-up item with the
  replay numbers.

## Memory Rules

The whole build's peak memory stays within 2% of main. The lowest
`MemAvailable` stays within 200 MiB of main's on the template. In the
baseline, the parallel stream phase peaked at 5,374 MiB in the unit's
cgroup, the serial projection at 4,964 MiB, and the view comparison at
5,512 MiB. Like a stream worker, each projection worker holds at most two
transient base documents: the document that it reads, and a link
destination that a link check renders when neither the link result store
nor the render cache holds it. The serial loop could hold the same two on
its one thread. The paired runs of Milestone 2 measure the peak.

## Milestone 1: Parallel workspace projection

Depends on: none

- [x] Add a red unit test: the projection of static output schedules its
      details on the generation's task scheduler and keeps the result of the
      sequential projection when the tasks finish in another order.
- [x] Add a red unit test: the first failed detail in path order returns
      its error, whatever order the tasks finish in, and later details skip.
- [x] Implement design call 1, option A, in
      `crates/mokly-static/src/comparison_details.rs`.
- [x] Update the `mokly-static` README.
- [x] Record design call 1, option E, and design call 2, option D, as
      follow-up items.

## Milestone 2: Proof

Depends on: 1

- [x] Byte-compare the full Conductive output of main and of the branch, and
      the `examples/basic` output, with a strict comparison.
- [x] Compare the warnings and diagnostics of both arms. Compare the
      distinct forwarded sidecar console lines, because their count follows
      the number of sidecar starts. Show the spread of two main runs.
- [x] Run three interleaved untimed build pairs and one publish pair of each
      arm, with the memory sampler.
- [x] Run the targeted tests, the repository suite, and the complete gate.
      The complete gate ran on `bb7425386` in the nested workspace "Page
      writes gate check". Every suite passed except `cloud-rust`: seven
      `mkc-api` and `mkc-catalogue-server` tests wait 15 s for an API start
      on that machine's slow disk. The pull request's CI runs that suite.

Evidence: `.context/page-writes/bytes-*.txt`, `.context/page-writes/diagnostics-d1-vs-d2.txt`,
and `.context/page-writes/runs/summary.txt` in the workspace.

## Milestone 3: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Commit with Conventional Commits and push the branch. Send the SHA to
      the performance orchestrator.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the design calls of this
      plan with their dates, a permalink to this plan, and the follow-up
      items that the change adds.
