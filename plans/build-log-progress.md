# Progress in the build logs

Status: Active. On branch `calummoore/build-logs-progress-m2em`, no pull
request yet. The pull request that completes the work deletes this plan, as
the `plans` skill says.

A Mokly Cloud build runs `mokly publish` with `CI=1`, so the CLI selects its
plain output. Plain output prints no phase lines, so after its directory lines
the publish step writes nothing until its result. A main-branch build of
conductive took 8 to 11 minutes, and one pull-request build took 56 minutes
locally. Each attempt has 30 minutes. A reader of the build card cannot tell a
slow build from a stuck one. A terminal gets rich output, whose spinner names
the phase, but no output mode counts the rendered documents.

This change makes plain `build` and `publish` print progress lines on stdout:
a line when each phase starts and ends, a line for each comparison step, and
counted lines for rendering and uploading. Rich output shows the same render
counts on its spinner line, which it redraws in place. The cloud build output
redraws the progress lines in place too, and the runner shows each complete
line at once. Serve output and the idle limits do not change.

Contract owners:

- [CLI terminal output](../docs/protocol/mokly-terminal-output.md),
  [compatibility and errors](../docs/protocol/mokly-terminal-errors.md), and
  [comparison steps](../docs/protocol/mokly-terminal-steps.md), and the new
  progress page `docs/protocol/mokly-terminal-progress.md`.
- [Upload exchange](../docs/protocol/mokly-upload-exchange.md#accounting-and-output)
  and [cloud build runner](../docs/protocol/cloud/cloud-build-runner.md#budgets).
- [Cloud build sandbox output](../docs/protocol/cloud/cloud-build-sandbox.md#output),
  [cloud build API](../docs/protocol/cloud/cloud-build-api.md#listbuildlog),
  [viewer builds](../docs/protocol/cloud/viewer-builds.md#output-and-read-ordering),
  and [Changes check builds](../docs/protocol/cloud/changes-check-builds.md).
- The [`mokly-cli` README](../crates/mokly-cli/README.md), the CLI guides
  [`build`](../docs/guides/cli/build.md) and
  [`publish`](../docs/guides/cli/publish.md), and the
  [mockup fixtures README](../docs/mockups/src/fixtures/README.md).

Replaced ways:

- A lone carriage return becomes a newline → readers apply it as a terminal
  does. Consumers: `outputLines` in `packages/app/src/viewer/build-log.ts`,
  the check tail in `crates/mkc-publications/src/build_check_summary.rs`, and
  the mockup fixtures. Moved in Milestones 1, 7, and 8.
- The runner holds the last (longest token − 1) bytes → it holds only an end
  of the stream that can still become a token. Consumer: the redactor test
  that pins the hold. Moved in Milestone 6.

## Decisions

Cal answered all four decisions on 2026-11-30. The brainstorm notes are in
`.context/build-log-progress/brainstorm.md`. The options check of the same day
added decision 4 and the options D to F of decision 3. Its report is in
`.context/build-log-progress/options-check-report.md`.

1. **How a reader of a running cloud build sees how far it got.** Chosen:
   **B**. Plain output prints phase lines, comparison step lines, and upload
   counts. The CLI also counts the rendered documents of the head and the
   base.
   - Reason: rendering takes most of a large build, so without its count the
     log still goes quiet for most of the build.
   - Rejected: **A**, the same lines without the render count, because
     rendering then shows no line for many minutes. **C**, structured
     progress on the build card, because it needs a migration, an API field,
     app work, and mockups, and the log does not change.
   - Left out: a runner line during long silences, or the elapsed time of the
     step, because a stuck process gets the same signal. Forced rich output in
     the sandbox, because rich errors do not start with `[mokly/<code>]`, so
     the runner loses the failure cause. Translated `--debug-timings` records,
     because their stages are not a stable interface and their volume can
     pass the 64 MiB stream limit. No change, because it fails the goal.
   - Correction, checked by the options check: the head and the base render
     each full pass through `RenderWorkers::capture_window`, not `run`, and
     the base also renders early through `prefetch_tasks`. Every call passes
     through the CLI's `CaptureWorkers`, so a counting decorator in
     `mokly-cli` can count both sides.
2. **Which users of plain output see the progress lines, and on which
   stream.** Chosen: **B**. The lines are on by default, on stdout, for every
   plain `build` and `publish`.
   - Reason: every CI log gets progress, the lines stay in order with the
     result lines, and rich output already writes its phases on stdout.
   - Rejected: **A**, an opt-in environment variable that the runner sets,
     because other CI users then see no change. **C**, on by default on
     stderr, because the runner writes stdout before stderr each second, so
     the last progress line can show after the result line.
   - Added by the check: **D**, the lines on stderr by default, with a runner
     that keeps the order of the two streams. The check keeps B, because D
     needs a runner change and still breaks the empty-stderr rule.
   - Left out: a `--progress` option, because it is an opt-in, like A, so
     other CI users see no change.
3. **How the cloud build output shows progress without a long stream of
   lines.** Chosen: **C**. The cloud output redraws like a terminal. The API
   keeps lone carriage returns, and the viewer and the check tail replace the
   open line of the same stream with the text after one. The runner sets an
   environment variable that lets the CLI redraw its progress lines. Git's
   progress folds too.
   - Reason: only C gives the build card the one updating line that Cal asked
     for, and it also folds about 400 git lines in each checkout.
   - Rejected: **A**, keep every line, because the card then keeps about 200
     Mokly lines and 400 git lines. **B**, a viewer fold by the words of the
     CLI, because those words change between versions. **D**, fewer count
     lines, because the lines still stream. **E**, an API fold inside each
     chunk, because a run across chunks leaves stale lines. **F**, readers
     that apply carriage returns with no CLI change, because the Mokly lines
     still stream.
   - Left out: plain output that always redraws, because it breaks decision 2
     for scripts. A runner that folds lines before it stores them, because E
     gives the same view. A viewer fold of lines that differ only in digits,
     because it can hide real lines. A viewer fold of finished steps, because
     the running step still streams. A fetch without `--progress`, because a
     quiet fetch can reach the two-minute idle limit. A terminal emulator in
     the viewer, because the carriage return is the only control that matters.
4. **How the newest output reaches the build card at once, while the build
   tokens stay out of the log.** Chosen: **B**. The runner holds only the
   longest end of the stream that is the start of a token.
   - Reason: each complete line shows at once, and the runner still catches a
     token that arrives in two parts.
   - Rejected: **A**, keep the hold of 67 bytes, because the newest line then
     shows late and cut short. The `Mokly publish build: {directory}` line,
     about 52 bytes, stays hidden today until the next output.
   - Left out: a release after some quiet seconds, because a split token then
     leaks. Redaction when the API reads the log, because the stored log then
     holds tokens. A release at each line end only, because B releases the
     same bytes with no rule about the characters of a token.

Cal also asked on 2026-11-30 to "replace lines if the terminal supports it".
A terminal gets rich output, whose one spinner line the CLI redraws every 80
milliseconds. The render count goes on that line, as the upload count does.
Decision 3 gives the cloud build output the same redraw.

Cal answered three items of review round 1 on 2026-12-01. The findings file
`.context/reviews/calummoore/build-logs-progress-m2em/findings.md` holds their
full options and checks.

5. **Which earlier output a progress update may replace (finding 51).**
   Chosen: **C**. Each line of the build card and of the check tail holds the
   text of one stream: text of another stream, `system` included, ends the
   open line.
   - Reason: a redraw can then never reach the text of the other stream, and
     each reader changes by a few lines.
   - Rejected: **A**, end the open line at a carriage return only when it
     holds the other stream's text, because a count that shares the line with
     a warning then stays as a stale count. **B**, track which stream wrote
     each part of the open line, at a higher cost. **D**, end the other
     stream's text at a carriage return, which keeps `main`'s join for lines
     without redraws, at a higher cost.
   - Changed behaviour of `main`: a partial line of one stream no longer joins
     the next text of the other, so `added 1 pack` and then `age` show as two
     lines. The test "output reads alike across streams and Mokly's lines stand
     alone" of `packages/app/src/_tests_/viewer/build-log.test.ts` changes with
     it.
6. **Where a character or an escape that a chunk cut splits becomes whole
   (finding 53).** Chosen: **D**. The store keeps each runner chunk whole. The
   chunk that would cross the head's 256 KiB goes whole after the head.
   - Reason: both readers then decode whole characters again, and the change
     removes the store's split instead of adding code.
   - Rejected: **A** and **B**, join one stream's chunks in the check, because
     the check then disagrees with the build card. **C**, a store that cuts only
     at character and escape boundaries, Large. **E**, D and a runner cutter
     that never cuts inside an escape, Medium. **F**, a carry in the check's
     decoder, because the build card keeps `��`.
   - Changed behaviour of `main`: the head ends at the last whole chunk within
     256 KiB. The store test of the split changes with it. Logs stored before
     the change keep their cuts until the prune deletes them.
7. **How the build card and the check tail stay alike (item 55).** Chosen:
   **E**, in a branch after this merge: one table of reader cases that the
   Rust and the TypeScript tests both read. Follow-up item
   `plans/follow-ups/log-readers-fold-separately.md`.
   - Rejected: **A**, no change, because the readers differed twice. **F**,
     one fold in Rust that the API serves, Large, because it partly reverses
     decision 3. Take F if the readers differ again.

Cal answered two items of review round 2 on 2026-12-02. Both fix rounds of
this branch were used, so each answer goes to a later branch through its
follow-up item. Cal then asked to finalise the plan and open the pull request.

8. **Where an escape that a runner cut splits becomes whole (finding 106).**
   Chosen: **D**. The runner never cuts inside an escape, as it already never
   cuts inside a UTF-8 character. Follow-up item
   `plans/follow-ups/split-escapes-at-runner-cuts.md`.
   - Reason: it stops the split at the last cut source, so the readers keep
     no escape state.
   - Rejected: **A** and **B**, escape state that both readers carry across
     chunks and API pages, because they change the API's text rule and add a
     new way for the readers to differ. **C**, display text stored at
     ingest, Large, with a migration. **E**, display text only, because the
     raw escapes are lost.
9. **How the installed docs refer to pages that the package does not ship
   (item 110).** Chosen: **F**. The package build rewrites each such link to
   a versioned repository address. Follow-up item
   `plans/follow-ups/installed-docs-link-unshipped-pages.md`.
   - Reason: every installed link then works, and authors keep relative
     links that the link test checks.
   - Rejected: **A**, no change, because readers meet dead links. **G**, a
     link-test rule, because it adds a gate and leaves links to plans dead.

## Design

Design calls, mine, 2026-11-30:

- Only `build` and `publish` print progress lines. Serve keeps its plain
  output, because it compares again after each change.
- Without redraws, a count line prints at most once every 10 seconds, only
  when its count changed, and first 10 seconds after its pass starts. Phase
  and step lines print at once. A 30-minute build then writes about 200
  lines, far below the 1 MiB that the build log keeps.
- Plain lines reuse the rich labels, the rich upload label, and the duration
  format, without the indent, the spinner, the success glyph, and colour. The
  count noun is "documents", the word that the guides use. Proposed forms:
  `Rendering catalogue…` at the start,
  `Rendering catalogue · 3120 of 11030 documents` for a count,
  `Comparing with origin/main · rendering base catalogue` for a step, and
  `Rendering catalogue (4m 12s)` at the end. Milestone 1 settles the words
  under the copy rules of the `product-ui` skill.
- The end lines hold durations, and the count lines depend on time, so plain
  stdout now differs from run to run. Tests mask the durations and assert the
  line forms, as the `deterministic-tests` skill says.
- The redraw variable is `MOKLY_PROGRESS=redraw`. It acts only in plain
  output. Other values have no effect, as for `MOKLY_OUTPUT`. Plain output
  never redraws without it, also on a terminal.
- With redraws, the CLI ends each start, step, and count line with a carriage
  return, and each end line with a newline. It redraws a count at most once
  every 3 seconds, the poll interval of the build card, only when the count
  changed. Decision 3 said once a second. A faster redraw shows nothing more
  on the card, and each redraw costs one stored chunk: about 600 rows for a
  30-minute publish, not about 1,800.
- With redraws, a stdout line replaces an open redraw line. Before a stderr
  line, the CLI ends an open redraw line with a newline, so that the stderr
  line shows below it, as the rich reporter erases its spinner first.
- A carriage return makes the next text of the same stream replace the open
  line. Until that text comes, the line keeps its text, so a stopped build
  still shows its last count. A carriage return before a newline is a line
  end, as today.
- Forced rich output through a pipe keeps its start and end lines, with no
  count lines, because its contract keeps them deterministic.
- A counting decorator in the CLI's `CaptureWorkers` counts each document of
  the head and of the base once. Its totals come from the plans of each
  generation. The early base renders do not count, because the base capture
  counts the same documents. Bundling and graph preparation show no count.
  The fix of finding 1 (2026-12-01) moved the count into the graph: its
  capture jobs report each document that renders to an observer that the CLI
  gives each pass.
- The `[mokly/<code>]` error lines stay unchanged, and no progress line
  follows them, so the runner keeps reading the failure cause. With
  `MOKLY_DIAGNOSTIC=1` the cause chain still follows them, as on `main`
  (corrected on 2026-12-01 after finding 61).
- The publish step keeps no idle limit, because an older CLI prints no
  progress and graph preparation can stay quiet for minutes.
- The mockup fixtures add the `Mokly publish build: {directory}` line that
  each publish prints first. The terminal errors contract states it, so the
  product is right and the fixture changes.
- The terminal output page is at its 250-line cap, so a new page,
  `docs/protocol/mokly-terminal-progress.md`, owns the progress rules.
- Milestone 1 kept the proposed words. A count says `document` when its total
  is one. The comparison ends with the rich Changes line without its glyph,
  such as `Changes ready · 2 changes (3m 40s)`. Plain stdout now holds `…`
  and `·`, as the rich labels do.
- The published drawing keeps its elision line above the first view of the
  Output box, because a long real log also opens on its newest line.
- A rich base count line can pass 80 columns. The width rule cuts it, and
  Milestone 4 tests that case.
- The drawings keep `mokly --version` at `0.18.0` until the release that
  prints progress exists. A post-merge TODO draws that release.
- When text of the other stream arrives while a line waits for its redraw,
  that text ends the waiting line and starts a line of its own. The viewer
  builds page already requires the output in the order of the log, and a
  line for each stream would show a later line above an earlier one.
  Decision 5 of 2026-12-01 widens this call: text of another stream ends
  every open line, also one that does not wait for a redraw.
- The infra recording check of the plain `publish` output skips the progress
  lines and keeps comparing the exact strings, because their durations and
  counts change from run to run.
- In timing mode, `build` and `publish` end their timing span before they
  write an error, so the timing lines come before the `[mokly/<code>]` error
  lines.
- Stdout flushes after each write, because a redraw line ends without a
  newline and a line-buffered stream would hold it back.
- The viewer and the GitHub check tail give the same lines for the same
  chunks. A random comparison of 600,000 cases found no difference. So the
  viewer follows the tail in its edge cases: a chunk of the other stream with
  no text does not end a waiting line, a lone carriage return on an empty
  line does nothing, and a stderr newline right after a stdout redraw adds an
  empty line. The CLI never writes that last case, because it ends its redraw
  line before any stderr line.

Design calls of the review rounds, 2026-12-01:

- Finding 53 is fixed in this branch, although a Rare product bug that is not
  High waits for a later branch. This branch caused the broken check text,
  option D removes the store's split, and the report that Cal answered named
  53 among the fixes of this branch.
- The build card folds `system` chunks with the same stream rule as the other
  streams, as the check tail does. The runner ends each system chunk with a
  newline, so their lines show as before. The Codex implementor made this
  call.
- The wider fix of finding 57 is a test hold for the progress timer (G), not
  a duration normaliser that drops count lines (F), because F loosens every
  exact stdout assertion.
- The stale docs that the check of finding 59 found are fixed with finding
  61, because fix round 1 left both behind.
- `origin/main` was merged before the second fix round, so that the gate ran
  on the final base.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

The mocked output of the cloud build card changes: the publish step shows its
progress, and each redrawn line shows in its final state.

- [x] Read the `mockups` and `product-ui` skills. Settle the words of the
      start, count, step, and end lines.
- [x] Draw the progress lines in the new
      `docs/mockups/src/fixtures/build-publish-output.ts`, split from
      `build-output.ts`: `publishingOutput` with the head count,
      `publishStoppedOutput` with the base step's last count, and
      `publishedOutput` with each end line. Start each publish output with the
      `Mokly publish build: {directory}` line. Draw each redrawn line in its
      final state. `fetched` already did.
- [x] Update the fixture comments, the fixture README, and the patterns of
      `docs/mockups/src/_tests_/build-fixtures.test.ts` when they change.
- [x] Run `npm run mockups:test`, `npm run mockups:typecheck`, and
      `npm run mockups:check`. Smoke-test the running, timed-out, and
      published build pages in their web and mobile variants.
- [x] Update the design and the TODOs of this plan for each problem that
      the mockups show.

Evidence: `.context/build-log-progress/m1-report.md` and the screenshots in
`.context/build-log-progress/mockups/`.

## Milestone 2: Documentation and protocol

Depends on: 1

- [x] Add `docs/protocol/mokly-terminal-progress.md` with the rich spinner
      count, the plain lines, the count schedule, the redraw variable, and the
      commands that print them. Link it from the terminal output and
      comparison steps pages.
- [x] Update the plain rules of `docs/protocol/mokly-terminal-errors.md`,
      the step rule of `docs/protocol/mokly-terminal-steps.md`, and the
      progress sentence of `docs/protocol/mokly-upload-exchange.md`. Keep
      each page under its cap.
- [x] In `docs/protocol/cloud/cloud-build-runner.md`, give the publish step
      the redraw variable, its new reason for no idle limit, and what its
      output prints.
- [x] State the new hold rule in the Output section of
      `docs/protocol/cloud/cloud-build-sandbox.md`.
- [x] State the redraw rule in the cloud build API, viewer builds, and
      Changes check pages.
- [x] Give each changed page whose behaviour is not built yet a status line
      that links the heading of the milestone that builds it.

Evidence: `.context/build-log-progress/m2-report.md`.

## Milestone 3: Render counts

Depends on: 2

- [x] Read the `rust` and `testing` skills. Confirm which worker calls render
      the head and the base in `build` and `publish`: `capture_window`,
      `prefetch_tasks`, and `run` when the head capture does not fit.
- [x] Add the counting decorator in `crates/mokly-cli`. It reports each count
      through the `Phases` boundary of the one-shot reporter. Serve gets no
      decorator.
- [x] Unit-test the head and base counts, parallel completion, the early base
      renders, and no count outside a pass.
- [x] Remove or narrow each status line that links this milestone.

Evidence: `.context/build-log-progress/m3-report.md` and the logs in
`.context/build-log-progress/logs/`.

## Milestone 4: Progress lines, spinner counts, and redraws

Depends on: 3

- [x] Rich: show the render count on the spinner label of the head render
      and of the base render step. Test a base count line at 80 columns.
- [x] Plain: print the start, step, count, and end lines on stdout, with the
      count schedule on the injected clock of `one_shot::Lines`. Keep the
      cache line, warnings, errors, and result lines as they are.
- [x] With `MOKLY_PROGRESS=redraw`, end the start, step, and count lines with
      a carriage return, redraw counts at most once every 3 seconds, and end
      an open redraw line before a stderr line.
- [x] Update each test that pins the exact plain stdout of `build` or
      `publish`. Unit-test each line form, both count schedules, and the
      redraw frames with a fake clock. Run each new test 10 times.
- [x] Update `crates/mokly-cli/README.md`. Run `cargo xtask mokly-fixtures`
      and commit any change.
- [x] Make the recording check in `infra/scripts/catalogue_recording_streams.py`
      skip the progress lines of the plain `publish` output, find the build and
      cache lines by their prefix, and compare every other line exactly. Test
      it with a recording that has progress lines, and update the recording
      rules in `infra/tests/fixtures/README.md`.
- [x] Smoke-test `build` of `examples/basic` in a terminal, with `CI=1`, and
      with `CI=1 MOKLY_PROGRESS=redraw`. Save the outputs under
      `.context/build-log-progress/`.
- [x] Remove or narrow each status line that links this milestone.

Evidence: `.context/build-log-progress/m4-report.md`, the smoke outputs in
`.context/build-log-progress/smoke/`, and the logs in
`.context/build-log-progress/logs/`.

## Milestone 5: Guides

Depends on: 4

- [x] Say in `docs/guides/cli/build.md` and `docs/guides/cli/publish.md`
      what the command prints while it runs, in a terminal and in CI.

Evidence: `.context/build-log-progress/m5-m7-report.md`.

## Milestone 6: Runner shows the newest output

Depends on: 2

- [x] Read the `rust` skill. In `crates/mkc-build-sandbox/src/redact.rs`,
      hold only the longest end of the pending bytes that is the start of a
      token.
- [x] Keep every split-token test. Change the test that pins the hold, and
      test that a complete line and a line that ends with a carriage return
      show at once.
- [x] Remove or narrow each status line that links this milestone.

Evidence: `.context/build-log-progress/m5-m7-report.md` and the logs in
`.context/build-log-progress/verification-m5-m7/`.

## Milestone 7: Cloud output redraws, backend

Depends on: 4

- [x] Keep lone carriage returns in `normalize` of
      `crates/mkc-publications/src/build_log_text.rs`. Apply them in the
      output tail of the GitHub check.
- [x] Set `MOKLY_PROGRESS=redraw` in the environment of the publish step in
      `crates/mkc-build-sandbox`.
- [x] Change the log text description in `crates/mkc-api/src/builds/views.rs`
      and run `cargo xtask openapi`, which regenerates the OpenAPI document
      and the TypeScript client.
- [x] Test the normalizer, the tail, and the step environment.
- [x] Remove or narrow each status line that links this milestone.

Evidence: `.context/build-log-progress/m5-m7-report.md` and the logs in
`.context/build-log-progress/verification-m5-m7/`.

## Milestone 8: Cloud output redraws, viewer

Tags: ui

Depends on: 7

- [x] Apply carriage returns in `outputLines` of
      `packages/app/src/viewer/build-log.ts`, also across chunks. Test a
      redraw split over two chunks, a carriage return before a newline, and
      a redraw after a line of the other stream.
- [x] Add a browser spec in which a redrawn progress line updates in place on
      the build card, and save a screenshot of it under
      `.context/build-log-progress/`.
- [x] Remove or narrow each status line that links this milestone.

Evidence: `.context/build-log-progress/m8-report.md`, the screenshot
`.context/build-log-progress/viewer-redraw.desktop.png`, and the logs in
`.context/build-log-progress/verification-m8/`.

## Milestone 9: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
      On 2026-12-01, after the merge of `origin/main`, 14 suites passed
      locally. This machine has no Terraform, Helm, or `xvfb-run`, so
      `cloud-terraform`, `cloud-helm`, `cloud-toolchain-pins`, the desktop
      smoke, two Helm tests of `cloud-infrastructure`, and `native` run in
      the CI of the pull request.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] After the next release, run a cloud build of a large catalogue. Check
      that the build card shows the progress lines.
- [ ] Draw the version of that release in the `mokly --version` lines of the
      build output mockups, in place of `0.18.0`.
