# Measurements do not prove their workload runs

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-03, from branch
  `calummoore/conductive-projection-skips-proven-base-am13`, the wider fix of
  finding 2 of its first review round.
- **Location:** None. The rule lives in the instructions of the performance
  work, not in the repository.
- **Reason:** The fix changes Cal's rule for every performance measurement and
  adds a stricter check, and only Cal can change that rule.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Cal:** the maintainer of Mokly (`calummoore` on GitHub), who owns the
    performance work and sets its rules.
  - **Performance orchestrator:** the agent session that runs the official
    performance checks and merges for Cal.
  - **Changed path:** the code that a performance change alters, such as the
    reads that it skips or the data that it keeps.
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
- **Background:**
  - Cal's rule of 2026-12-03 for every performance change measures
    interleaved pairs of untimed builds against `main`. Cal gave it in the
    instructions of the performance work, not in this repository. Its bars
    are a time goal that the performance orchestrator sets for each change,
    for example at least 3% shorter on the mean and shorter in every pair,
    the peak memory within 2% of `main` on the mean of the pairs, and the
    lowest MemAvailable within 200 MiB of `main` in each pair. The
    performance orchestrator runs the official measurements.
  - The rule does not ask a measurement to show that its workload runs the
    changed path.
  - Option B of `plans/follow-ups/input-changes-from-view-comparison.md`
    keeps changed caller props in the comparison result. Conductive pull
    request #709 has no changed view, and an edit of a component's own markup
    changes views but no caller prop. Such a workload keeps no props, so the
    memory bars pass with an empty payload.
- **Problem:** A measurement can pass its bars while its workload never runs
  the code that the change alters. The first review of the branch above found
  this gap in the planned memory check of the input change fix.
  `plans/follow-ups/native-html-head-usage-overhead.md` records a cost that
  only the native HTML workload showed, and the Cloud and React measurements
  did not.
- **Impact if no action:** A later performance change can pass with an empty
  or unrepresentative workload, and its cost then shows only in production
  builds.
- **Root question:** How does each performance measurement show that its
  workload runs the path that the change alters?
- **Options:**
  - **A.** Change nothing. Each follow-up item names its own workload and
    count, as `plans/follow-ups/input-changes-from-view-comparison.md` now
    does. A later item can forget it. Effort: Small.
  - **B.** Add one clause to Cal's rule: each measurement report gives a
    count that shows that the workload runs the changed path, such as the
    number of skipped reads or of kept changes. When a fallback path can
    publish the same output, the count comes from the changed path itself,
    in its timing records. A zero count voids the result. It changes a user
    rule and adds a stricter check. Effort: Small.
  - **C.** Keep a shared scale workload for each kind of changed path in the
    large fixture of `tests/fixtures/large`, with a known count. The
    timings protocol says that its benchmark expects zero Changes
    (`docs/protocol/mokly-timings.md:183`), so this changes a requirement.
    Its screens pass short props, so it cannot show a cost at Conductive's
    scale. Effort: Medium.
- **Left out:** Counting the published output as the proof in every case. A
  count from the build output shows the shape of the workload. It shows the
  changed path only when no fallback path publishes the same output. A
  change with such a fallback counts at its path, in its timing records, as
  `review.capture-side` counts `views` and `uncapturedViews`
  (`docs/protocol/mokly-timings.md:65`).
- **Wider fix:** B. It catches an empty workload in every later measurement,
  whatever the changed path is.
- **Previous examples:**
  - `plans/follow-ups/native-html-head-usage-overhead.md`, a cost that only
    one workload showed.
  - The former item on parallel before snapshot renders, deleted on
    2026-12-03 when the view pass began to write each before document at its
    view's turn. Its gain showed only on pull requests whose views change, so
    a measurement on Conductive pull request #709 ran none of its changed
    code.
- **Related:**
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its option B
    records the number of carried changes before it reads the memory
    results, the direct form of B here. Neither item waits for the other.
  - `plans/follow-ups/timings-table-omits-capture-stages.md`: its option A
    adds a row to the core span table of `docs/protocol/mokly-timings.md`,
    which moves line 183 that option C here cites. Update the line in the same
    change. Neither item waits for the other.
  - `plans/follow-ups/heap-growth-gains-missed-template.md`: the same
    measurement rule. That item applies Cal's memory bars of 2026-12-03 to
    the heap growth factor of the sidecars, and the factor 1.75 fails both
    bars. Neither item waits for the other.
  - `plans/follow-ups/view-pass-progress-and-timings.md`: the same page lines.
    Its work adds a row for the new `output.views` span to the core span
    table of `docs/protocol/mokly-timings.md`, which moves line 183 that
    option C here cites. It can also change the `review.capture-side` row at
    line 65, which **Left out** here cites. Update the lines in the same
    change. Neither item waits for the other.
- **Recommendation:** B. A count costs little, and it voids a result that
  measured nothing.
- **Action:** ask the user, because B changes Cal's rule for performance
  measurements and adds a stricter check, which only Cal can decide.
