# Parallel output renders

Status: Active. On branch `calummoore/cpu-performance-issue-59gf`, no pull
request yet. The pull request that completes the work deletes this plan, as
the `plans` skill says. The code milestones wait for the user's approval of
this plan.

`mokly build` and `mokly publish` render every view in the head capture, in a
sliding window over all sidecars. The capture keeps views only up to its
256 MiB bound. Assembly then reads every view again, in route order, in a plain
loop on the calling thread (`crates/mokly-static/src/assembly.rs`). Each view
that the capture and the render cache do not hold renders again, one at a
time, on one sidecar. For conductive at `3371d05f2`, the capture keeps 986 of
6,884 views. So 5,898 views render again serially, which takes 283 to 422 s of
a 480 to 725 s build in an E2B sandbox. During that time one core is busy and
the others are idle, so a larger sandbox does not make the build faster. The
measurements are in `.context/cpu-perf/`.

This change makes assembly read its views through the ordered comparison
stream that the comparison already uses. Workers render the views ahead of
assembly, up to twice the worker count, and the sidecar pool limits how many
render at the same time. Assembly still consumes and writes each view in
route order, so the output bytes and the order of errors stay the same. The
change does not stop the second render of a view that the capture drops. A
disk-backed capture, which removes it, is a later change.

Contract owners:

- [Comparison serving](../docs/protocol/mokly-comparison-serving.md), the
  capture and output read rules.
- The [mokly-static README](../crates/mokly-static/README.md).

## Decisions

1. **How a large build renders each view, or uses every sidecar for every
   render.** Cal chose **B** on 2026-11-30: before assembly, render the
   missing views in parallel, up to the sidecar capacity. The options were:
   - A. Change nothing.
   - B. Render the views that assembly needs in parallel, ahead of assembly.
     No requirement changes. Views that the capture drops still render twice.
   - C. Let the capture send views that do not fit its bound to a private disk
     store, so that each view renders once. This changes the capture rules in
     the comparison serving doc.

   Left out: a larger in-memory capture, because memory then grows with the
   catalogue. Setting `MOKLY_SIDECARS` in the cloud, because it does not touch
   the serial reads and it turns off sidecar memory admission. B gives most of
   the gain soon with no protocol change. C stays the wider fix.

## Design

- My call, 2026-11-30: assembly uses
  `RenderGeneration::schedule_comparison_stream`. It already gives an ordered
  window of twice the worker count, joins all admitted work, and stops on the
  first failed consumption. A new scheduler would repeat it. The capture
  window was not chosen, because it releases slots by completion and needs an
  extra reorder buffer for in-order writes.
- My call, 2026-11-30, changed during Milestone 2: a map keyed by route index
  holds each rendered result until assembly writes it, in place of a fixed
  ring. It does not assume the window size of the stream. The stream admits at
  most twice the worker count, so memory holds at most that many views.
- My call, 2026-11-30, changed during Milestone 2: assembly keeps its
  stage-writer checkpoint before each write. After a failed write, tasks that
  have not started skip their render. The graph's render path keeps its own
  cancellation checks. A cancellation check in each task was dropped, because
  `check_cancelled` has no default and every generation mock would need it.
- My call, 2026-12-01, changed after review finding 1: a task that has not
  started also skips its read when the command signal is set. It reads the
  signal through the stage writer's cancellation handle. The graph's render
  path checks cancellation, but a restore from the head capture and its
  source fallback do not, so an interrupt could still start queued restores.
- My call, 2026-12-01, after review finding 6: the result map of the
  assembly reads has `store` and `take` methods that take the lock only after
  a read returns, so no read runs while the lock is held. A shared
  ordered-results helper in `mokly-graph` is a follow-up item.
- My call, 2026-11-30: when the stream ends before it supplies every
  document, assembly fails with the internal error `IncompleteDocuments`
  instead of writing a partial catalogue. No product path reaches it today.
- My call, 2026-11-30: the first failed render in route order is the error
  that assembly returns, as today. Renders that started after it finish and
  are dropped.
- My call, 2026-11-30: this branch starts from
  `calummoore/parallel-rendering-rpdj`, the stream output change, because
  that branch rewrote `assembly.rs`. This branch rebases onto `main` after
  that pull request merges.

## Milestone 1: Documentation and protocol

Depends on: none

State the output read rule and its decision.

- [x] In `docs/protocol/mokly-comparison-serving.md`, state that the output
      reads its views in route order through a window of twice the worker
      count, and that the sidecar capacity limits the renders. Record the
      decision with its rejected options.
- [x] Update the `mokly-static` README: assembly reads views through the
      generation's ordered stream.

## Milestone 2: Parallel output reads

Depends on: 1

Read assembly's views through the ordered stream.

- [x] Move the view loop of `CatalogueAssembler::assemble` to a new module
      that implements `ComparisonTask` and `ComparisonConsumer`, and keep `assembly.rs` under 200 lines.
- [x] Test: views are written in route order with the same bytes and usage
      when the stream completes them out of order.
- [x] Test: the first failed render in route order is the returned error,
      and later results are not written.
- [x] Test: cancellation before a write stops assembly with the cancellation
      error.
- [x] Test: a stream that ends before every document fails with an
      internal error and writes no partial catalogue.
- [x] Run `cargo nextest run -p mokly-static` and the tests of every crate
      whose mocks need a new clause.

## Milestone 3: Measurement

Depends on: 2

Show the time gain and the byte identity on conductive.

- [x] Build conductive at `3371d05f2` with `--no-changes` with the old and
      the new CLI, alternating, two runs each, on this computer.
- [x] Compare every output file of the old and the new build by SHA-256.
- [x] Record the wall time, the time after the capture, and the peak RSS
      under `.context/parallel-output-renders/`, and name the file here.

Evidence: `.context/parallel-output-renders/measurements.md`.

## Milestone 4: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Rebase onto `main` after the stream output pull request merges.
- [x] Add a follow-up item under `plans/follow-ups/` for the disk-backed
      capture, option C of the decision, so that each view renders once.
- [x] State the window of rendered views in the memory rule of
      `docs/protocol/mokly-export.md`, which still said one view at a time.
- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

Evidence: `.context/parallel-output-renders/follow-up-items-check-1.md` to
`-3.md`, and the review folder
`.context/reviews/calummoore/cpu-performance-issue-59gf/`. The plan deletion
and the pull request wait for the user's answer on review finding 5.

## Post-merge follow-up (non-blocking)

- [ ] Run one conductive publish in Mokly Cloud on `mokly-build-v10`, and
      compare its build time with the earlier 10 to 12 minutes.
