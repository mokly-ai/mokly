# Progress in the build logs

Status: Active. On branch `calummoore/build-logs-progress-m2em`, no pull
request yet. The pull request that completes the work deletes this plan, as
the `plans` skill says. Decisions 3 and 4 wait for the user.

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
counts on its spinner line, which it redraws in place. Serve output and the
idle limits do not change. Decision 3 decides whether the cloud build output
also redraws lines. Decision 4 decides whether the runner shows the newest
line at once.

Contract owners:

- [CLI terminal output](../docs/protocol/mokly-terminal-output.md),
  [compatibility and errors](../docs/protocol/mokly-terminal-errors.md), and
  [comparison steps](../docs/protocol/mokly-terminal-steps.md).
- [Upload exchange](../docs/protocol/mokly-upload-exchange.md#accounting-and-output)
  and [cloud build runner](../docs/protocol/cloud/cloud-build-runner.md#budgets).
- The [`mokly-cli` README](../crates/mokly-cli/README.md), the CLI guides
  [`build`](../docs/guides/cli/build.md) and
  [`publish`](../docs/guides/cli/publish.md), and the
  [mockup fixtures README](../docs/mockups/src/fixtures/README.md).
- With decision 3 C or F: [cloud build API](../docs/protocol/cloud/cloud-build-api.md#listbuildlog),
  [viewer builds](../docs/protocol/cloud/viewer-builds.md#output-and-read-ordering),
  and [Changes check builds](../docs/protocol/cloud/changes-check-builds.md).
- With decision 4 B: [cloud build sandbox output](../docs/protocol/cloud/cloud-build-sandbox.md#output).

Replaced ways, with the recommended options:

- Decision 3 C or F: a lone carriage return becomes a newline → readers apply
  it as a terminal does. Consumers: `outputLines` in
  `packages/app/src/viewer/build-log.ts`, the check tail in
  `crates/mkc-publications/src/build_check_summary.rs`, and the mockup
  fixtures. Moved in Milestones 1, 7, and 8.
- Decision 4 B: the runner holds the last (longest token − 1) bytes → it holds
  only an end of the stream that can still become a token. Consumer: the
  redactor test that pins the hold. Moved in Milestone 6.

## Decisions

Cal answered decisions 1 and 2 on 2026-11-30. The brainstorm notes are in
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
   - The check found no new option. It found that the runner hides the newest
     line while a process is quiet. Decision 4 asks about it.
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
     other CI users see no change. Correction by the check: the runner reads
     `--version` first, so it could pass the option only to a CLI that has it.
3. Open, in the full layout below.
4. Open, in the full layout below.

Cal also asked on 2026-11-30 to "replace lines if the terminal supports it".
A terminal gets rich output, whose one spinner line the CLI redraws every 80
milliseconds. The render count goes on that line, as the upload count does.
Lines stream only where the output cannot redraw: CI logs, pipes, and the
cloud build output. Decision 3 asks whether the cloud build output redraws.

### 3. Cloud output streams every redrawn line

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Large.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `crates/mkc-publications/src/build_log_text.rs:15`.
- **Terms:**
  - **Carriage return:** the control character that moves a terminal back to
    the start of a line, so that the next text redraws that line.
- **Background:**
  - The Output box of the build card shows about twenty lines and follows
    the newest line.
  - The API turns each lone carriage return into a newline. The output tail
    of the GitHub check uses the same rule on the stored bytes.
  - So each redraw becomes a new line. On 2026-11-30, a local
    `git fetch --progress` of this repository wrote 404 redraws and 8 real
    lines. The checkout step of every cloud build runs that command.
  - With decisions 1 and 2, a long publish adds about six lines a minute.
- **Problem:** The cloud build output cannot redraw a line. So progress that
  a program redraws shows as a long stream of lines, which Cal asked to
  avoid where the output can redraw.
- **Impact if no action:** Every checkout keeps about 400 git progress lines,
  and a 30-minute publish adds about 200 Mokly progress lines. A reader
  scrolls past them to find the install output or an error.
- **Root question:** How does the cloud build output show progress without a
  long stream of lines?
- **Options:**
  - **A.** Keep the lines, as most CI logs do. A count line prints every 10
    seconds. The git progress lines stay. Effort: Small.
  - **B.** The viewer folds a run of Mokly progress lines into its newest
    line, by their words. The git lines stay. The viewer then depends on the
    words of the CLI, which differ by CLI version. Effort: Medium.
  - **C.** The cloud output redraws like a terminal. The API keeps lone
    carriage returns. The viewer and the check tail replace the open line of
    the same stream with the text after a lone carriage return. The runner
    sets an environment variable that tells the CLI that the output can
    redraw. The CLI then ends each start and count line with a carriage
    return, and redraws the count at most once a second. Git's progress
    folds too. Effort: Large.
  - **D.** Keep the lines, but print fewer count lines: one every 10 seconds
    in the first minute of a pass, then one each minute. A 30-minute publish
    adds about 50 lines, not about 200. The git lines stay. D combines with E
    or F. Effort: Small.
  - **E.** The API folds the redraws inside each chunk. It keeps the first
    and the last part of each run, and returns no carriage return. The CLI,
    the viewer, and the check tail do not change. The git lines drop to a few
    per second of fetch. A run across chunks leaves a few stale lines. Effort:
    Medium.
  - **F.** The readers apply carriage returns, as in C, but the CLI does not
    change. Git's progress folds into one line. The Mokly lines stay. Effort:
    Medium.
- **Left out:**
  - The CLI always redraws in plain output. It breaks decision 2 for every
    other reader, such as a script that reads stdout by line.
  - The runner folds progress lines before it stores them. It can fold only
    what one cut holds, and E gives the same view and keeps the stored bytes.
  - The viewer folds lines that differ only in digits. It can hide real
    lines, such as two errors that differ only in a line number.
  - The viewer groups the output by step and folds finished steps. The
    running step still streams.
  - The fetch drops `--progress`. The Mokly lines stay, and a quiet fetch can
    reach the two-minute idle limit of the checkout step.
  - A terminal emulator in the viewer. The runner sets `NO_COLOR=1`, so the
    carriage return is the only control that matters, and C handles it.
- **Wider fix:** C. It gives the cloud output the redraw rule of a terminal,
  so the output of every program that redraws a line folds.
- **Previous examples:** The rich spinner, which redraws one line. The
  `fetched` fixture of the build output mockups, which draws only git's final
  lines.
- **Related:** Decisions 1 and 2 add the lines that this decision folds.
  Every option needs decision 4 B to show the newest line at once. Milestone
  1 draws the running publish after the answer.
- **Recommendation:** C. Only C gives the build card the one updating line
  that Cal asked for, and it also folds about 400 git lines in each checkout.
  F with D is the next best choice, with less work.
- **Action:** ask the user, because C changes the rule of the cloud build API
  that turns a lone carriage return into a newline, and its variable is new
  behaviour that no requirement covers.

### 4. Newest output line shows late and cut short

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `crates/mkc-build-sandbox/src/redact.rs:19`.
- **Background:**
  - The runner removes the two build tokens from the output before it stores
    a chunk.
  - So that it also catches a token that arrives in two parts, it holds back
    the last bytes of each stream until more output comes or the process
    ends. It holds back one byte less than the longest token: 67 bytes.
  - The proposed progress lines have 23 to 59 bytes. The
    `Mokly publish build: {directory}` line has about 52 bytes in a cloud
    build, so today it stays hidden until the next output.
- **Problem:** While a process is quiet, the build log does not show its last
  67 bytes. So the newest line does not show, and the line before it shows
  cut short. At the start of a quiet phase, this can last minutes.
- **Impact if no action:** The build card shows a count one line old and cut
  in the middle, such as `Rendering catalogue · 29`. Under decision 3 C, the
  one redrawn line shows such a cut, older update.
- **Root question:** How does the newest output reach the build card at once,
  while the build tokens stay out of the log?
- **Options:**
  - **A.** Keep the hold. Effort: Small.
  - **B.** Hold only the longest end of the stream that is the start of a
    token. The runner still catches a token that arrives in two parts. A line
    that ends with a newline or a carriage return shows at once, because no
    token starts with those characters. Change the Output section of the sandbox
    doc and the redactor test that pins the hold. Effort: Small.
- **Left out:**
  - Release the held bytes after some seconds of quiet. A token that arrives
    in two parts then leaks.
  - Remove the tokens when the API reads the log. The stored log then holds
    tokens, which breaks the rule that tokens never leave the buffer.
  - Release at each line end only. B releases the same bytes at a line end,
    and also inside a long line, with no rule about the characters of a
    token.
  - Fewer than three approaches are real, because only the redactor knows
    which bytes can still become a token.
- **Wider fix:** B. It shows the newest output of every program in every
  step, not only of Mokly.
- **Previous examples:** None found.
- **Related:** Decisions 1 and 3. Every option of decision 3 needs B to show
  the newest line at once.
- **Recommendation:** B. It shows each complete line at once and keeps the
  same protection against a token that arrives in two parts.
- **Action:** ask the user, because B changes the hold rule that the Output
  section of the cloud build sandbox doc states, and that rule protects the
  build tokens.

## Design

Design calls, mine, 2026-11-30:

- Only `build` and `publish` print progress lines. Serve keeps its plain
  output, because it compares again after each change.
- The count schedule follows decision 3. Until the answer, Milestone 4 uses a
  count line at most once every 10 seconds, only when its count changed, and
  first 10 seconds after its pass starts. Phase and step lines print at once.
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
- Plain output never redraws by itself, also on a terminal, because it is the
  automation contract and `--debug-timings` writes to the same terminal. Only
  the runner variable of decision 3 C turns on its redraws.
- Forced rich output through a pipe keeps its start and end lines, with no
  count lines, because its contract keeps them deterministic.
- A counting decorator in the CLI's `CaptureWorkers` counts each document of
  the head and of the base once. Its totals come from the plans of each
  generation. The early base renders do not count, because the base capture
  counts the same documents. Bundling and graph preparation show no count.
- The `[mokly/<code>]` error lines stay unchanged and last, so the runner
  keeps reading the failure cause.
- The publish step keeps no idle limit, because an older CLI prints no
  progress and graph preparation can stay quiet for minutes.
- The mockup fixtures add the `Mokly publish build: {directory}` line that
  each publish prints first. The terminal errors contract states it, so the
  product is right and the fixture changes.
- The terminal output page is at its 250-line cap, so a new page,
  `docs/protocol/mokly-terminal-progress.md`, owns the progress rules.

## Milestone 1: Mockups

Tags: mockup

Depends on: none, but its drawings wait for decisions 3 and 4. The mocked
publish output of the cloud build card changes from silence to progress lines.

- [ ] Read the `mockups` and `product-ui` skills. Settle the words of the
      start, count, step, and end lines.
- [ ] Draw the progress lines in `docs/mockups/src/fixtures/build-output.ts`:
      `publishingOutput` with the head count and, when compared, the base
      step, `publishStoppedOutput` with its last count, and `publishedOutput`
      with each start and end line. Start each publish output with the
      `Mokly publish build: {directory}` line. With decision 3 C or F, draw
      each redrawn line in its final state, also in `fetched`.
- [ ] Update the fixture comments, the fixture README, and the patterns of
      `docs/mockups/src/_tests_/build-fixtures.test.ts` when they change.
- [ ] Run `npm run mockups:test`, `npm run mockups:typecheck`, and
      `npm run mockups:check`. Smoke-test the running, timed-out, and
      published build pages in their web and mobile variants.
- [ ] Update the design and the TODOs of this plan for each problem that
      the mockups show.

## Milestone 2: Documentation and protocol

Depends on: 1

- [ ] Add `docs/protocol/mokly-terminal-progress.md` with the rich spinner
      count, the plain lines, the count schedule, and the commands that print
      them. Link it from the terminal output and comparison steps pages.
- [ ] Update the plain rules of `docs/protocol/mokly-terminal-errors.md`,
      the step rule of `docs/protocol/mokly-terminal-steps.md`, and the
      progress sentence of `docs/protocol/mokly-upload-exchange.md`. Keep
      each page under its cap.
- [ ] Give the publish step of `docs/protocol/cloud/cloud-build-runner.md`
      its new reason for no idle limit, and say what its CI output prints.
- [ ] With decision 3 C or F: state the redraw rule in the cloud build API,
      viewer builds, and Changes check pages. With C, also state the variable
      in the runner steps.
- [ ] With decision 4 B: state the new hold rule in the Output section of
      `docs/protocol/cloud/cloud-build-sandbox.md`.

## Milestone 3: Render counts

Depends on: 2

- [ ] Read the `rust` and `testing` skills. Confirm which worker calls render
      the head and the base in `build` and `publish`: `capture_window`,
      `prefetch_tasks`, and `run` when the head capture does not fit.
- [ ] Add the counting decorator in `crates/mokly-cli`. It reports each count
      through the `Phases` boundary of the one-shot reporter. Serve gets no
      decorator.
- [ ] Unit-test the head and base counts, parallel completion, the early base
      renders, and no count outside a pass.

## Milestone 4: Progress lines and spinner counts

Depends on: 3

- [ ] Rich: show the render count on the spinner label of the head render
      and of the base render step.
- [ ] Plain: print the start, step, count, and end lines on stdout, with the
      count schedule of decision 3 on the injected clock of `one_shot::Lines`.
      Keep the cache line, warnings, errors, and result lines as they are.
- [ ] Update each test that pins the exact plain stdout of `build` or
      `publish`. Unit-test each line form and the count schedule with a fake
      clock. Run each new test 10 times.
- [ ] Update `crates/mokly-cli/README.md`. Run `cargo xtask mokly-fixtures`
      and commit any change.
- [ ] Smoke-test `build` of `examples/basic` in a terminal and with `CI=1`.
      Save both outputs under `.context/build-log-progress/`.

## Milestone 5: Guides

Depends on: 4

- [ ] Say in `docs/guides/cli/build.md` and `docs/guides/cli/publish.md`
      what the command prints while it runs, in a terminal and in CI.

Milestones 6 to 8 follow the recommended options 4 B and 3 C. Rewrite or
delete them when the user chooses another option.

## Milestone 6: Runner shows the newest output

Depends on: 2, and decision 4 B.

- [ ] Read the `rust` skill. In `crates/mkc-build-sandbox/src/redact.rs`,
      hold only the longest end of the pending bytes that is the start of a
      token.
- [ ] Keep every split-token test. Change the test that pins the hold, and
      test that a complete line and a line that ends with a carriage return
      show at once.

## Milestone 7: Cloud output redraws, backend

Depends on: 4, and decision 3 C or F.

- [ ] Keep lone carriage returns in `normalize` of
      `crates/mkc-publications/src/build_log_text.rs`. Apply them in the
      output tail of the GitHub check.
- [ ] With C: set the redraw variable for the publish step in
      `crates/mkc-build-sandbox`. When it is set, the CLI ends each plain
      start and count line with a carriage return.
- [ ] Test the normalizer, the tail, the step environment, and the frames.

## Milestone 8: Cloud output redraws, viewer

Tags: ui

Depends on: 7

- [ ] Apply carriage returns in `outputLines` of
      `packages/app/src/viewer/build-log.ts`, also across chunks. Test a
      redraw split over two chunks, a carriage return before a newline, and
      a redraw after a line of the other stream.

## Milestone 9: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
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
