# Protocol promises a complete build after failure

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-publish-memory-headroom-ec6m`, review round 2,
  finding 8, "Protocol promises a complete build after failure". Its check
  removed it as outside the scope, because the cited sentences and the
  retention code are unchanged from `origin/main`.
- **Location:**
  - `docs/protocol/mokly-upload.md:225-226`: the section Output.
  - `docs/protocol/mokly-upload.md:86-91`: the cleanup and retention
    paragraph of the section CLI.
  - `docs/protocol/mokly-upload-validation.md:37-38`.
  - `docs/protocol/mokly-terminal-errors.md:32-34` and `:104-106`.
  - `docs/guides/ci/the-upload.md:159-161`: the same promise in a guide.
  - `crates/mokly-cli/src/publication/command.rs:85-143`: `Command::run`,
    the order of the checks, the allocation, the build, and the upload.
  - `crates/mokly-cli/tests/publish_tests.rs:57` and `:108`: the tests that
    show the behaviour.
- **Reason:** The protocol sentences and the retention code are unchanged
  from `origin/main`, so their correction is a docs change of its own.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Private directory:** the `mokly-publish-{random}` directory that
    `publish` makes for one run. It holds the `site` output directory and the
    reservation directory `.mokly-export-reservations` of the build.
  - **Build line:** the line `Mokly publish build: {directory}` that
    `publish` prints after it creates the private directory. It names the
    `site` directory.
- **Background:**
  - `Command::run` in `crates/mokly-cli/src/publication/command.rs` runs
    these steps:
    - Lines 85-96 check the checkout. A dirty checkout fails here, with no
      private directory and no build line.
    - Lines 97-106 read the publication metadata.
    - Line 107 creates the private directory, and line 109 prints the build
      line.
    - Line 121 builds. A configuration failure, a build failure, or a
      cancellation stops here, before `site` exists.
    - Lines 122-139 check HEAD and the checkout again, and then upload. A
      failure there keeps the private directory with a complete `site`.
    - Lines 141-143 remove the private directory after success, and warn
      when the removal fails.
  - The build writes into a stage inside its reservation, and the stage
    becomes `site` only at installation, by one rename at
    `crates/mokly-static/src/transaction.rs:221`, as
    `docs/protocol/mokly-export.md:145` requires. A failed build removes its
    stage, in `cleanup` of `crates/mokly-static/src/reservation.rs`. So a
    failure at line 121 leaves no `site`. The private directory is then
    empty, or it holds only the reservation directory. When the removal of
    the stage fails, the recovery error names the reservation.
  - Tests on `origin/main` check this behaviour, in
    `crates/mokly-cli/tests/publish_tests.rs`:
    - `clean_current_only_publish_reports_one_directory_then_the_real_build_failure`,
      at line 57: a configuration failure, `[mokly/config-invalid]`, prints
      one build line. Line 90 asserts that `site` does not exist, and line 97
      removes the private directory with `fs::remove_dir`, which works only
      on an empty directory.
    - `dirty_checkout_blocks_build_and_escape_paths_without_exposing_the_token`,
      at line 108: a dirty checkout prints nothing on standard output.
  - The protocol and one guide promise more:
    - `docs/protocol/mokly-upload.md:225-226`: "Failed publication leaves the
      complete built directory in place; it is not rolled back."
    - `docs/protocol/mokly-upload-validation.md:37-38`: "Failed publication
      leaves the complete built directory in place."
    - `docs/protocol/mokly-terminal-errors.md:32-34`:
      "`Mokly publish build: <directory>` appears once per `publish` process,
      before its build starts, and names the output inside the private
      directory that `publish` keeps after a failed upload."
    - `docs/protocol/mokly-terminal-errors.md:104-106`: "a failed `publish`
      leaves its local build available and is not rolled back."
    - `docs/guides/ci/the-upload.md:159-161`, after a table of upload
      failures: "A failed publish leaves the complete local build where it
      was written".
  - The section CLI of `docs/protocol/mokly-upload.md`, at line 88, says
    only: "A failed or cancelled upload retains the whole private
    directory."
  - Since the branch, the section Failures of the publish guide,
    `docs/guides/cli/publish.md:98-101`, gives the exact rule: "When publish
    fails after it prints the `Mokly publish build` line, it keeps its private
    directory. The private directory is the `mokly-publish-…` parent of the
    printed `site` path. After a failed upload, `site` holds the complete
    local build."
  - Since the branch, the private directory is in `/var/tmp` on Linux when
    `TMPDIR` is not set or is empty. A directory there usually stays after a
    restart, also an empty one.
  - Decision of 2026-12-02, by Cal, in the task message of the branch: "Keep
    the rules of the current code: outside the repository, a directory that
    this publication owns, the retained output of a failed publish, and
    cleanup that removes only the created directory." So the code keeps its
    retention rules, and the protocol must describe them.
- **Problem:** The protocol promises a complete build after every failed
  publication, and a build line for every `publish` process. The test at
  `crates/mokly-cli/tests/publish_tests.rs:57` shows a configuration failure
  that leaves an empty private directory with no `site`, and the test at
  `:108` shows a dirty checkout that prints no build line.
- **Impact if no action:** Users can look for a `site` that never existed,
  and they can miss the private directory that remains, for example in
  `/var/tmp`, where it usually stays after a restart.
- **Root question:** What can users recover or remove at each point where
  `publish` stops?
- **Options:**
  - **A.** State the retention rule once, in the paragraph of
    `docs/protocol/mokly-upload.md:86-91`: a failure after the allocation
    keeps the private directory, and `site` exists and is complete once the
    build succeeds. The section Output and
    `docs/protocol/mokly-upload-validation.md:37-38` link to that rule. The
    terminal page links to it, and it says that the build line prints once
    the private directory exists, so a failure before the allocation prints
    none. Correct the sentence of `docs/guides/ci/the-upload.md:159-161` to
    the same rule. Effort: Small.
  - **B.** A, and remove the private directory when a failure comes before
    the build installs `site`, because the directory then holds no build. A
    kept private directory then always holds a complete build, and no empty
    private directory stays in `/var/tmp`. Cost: it changes the behaviour that the
    test at `crates/mokly-cli/tests/publish_tests.rs:57` checks on
    `origin/main`, and the build line then names a path whose parent is
    gone, so it needs the user. Effort: Small.
- **Left out:**
  - Correct each of the five sentences in place, with no single home. It
    keeps five copies of one rule, which can drift again, so A is better on
    every point.
  - Create the private directory and print the build line before the checkout
    check. It creates a private directory for a dirty checkout, against the
    decision of 2026-12-02 to keep the rules of the current code.
  - Point the protocol to the publish guide. The protocol is the home of the
    requirements, and the guide only describes the product to its users.
  - Change nothing. It fails the goal.
- **Wider fix:** None. The documentation skill already requires one home for
  each rule, and docs that match the code.
- **Previous examples:**
  - `38e574a19` closed an earlier gap between the terminal protocol and the
    recovery hint of the CLI. That fix changed the CLI to meet the protocol.
  - On 2026-12-02 the branch gave the section Failures of the publish guide
    the exact retention rule.
- **Related:**
  - `plans/follow-ups/publish-cleanup-waits-for-reads.md`: the same
    paragraph, `docs/protocol/mokly-upload.md:86-91`, which that item cites
    for the cleanup after success. A adds the retention rule there, so the
    line reference of that item moves.
  - `plans/follow-ups/runtime-write-rule-temporary-storage.md`: it quotes "A
    failed or cancelled upload retains the whole private directory." from
    the section CLI of `docs/protocol/mokly-upload.md`. A replaces that
    sentence, so the quote of that item must follow.
  - `plans/follow-ups/windows-shared-tmp-exposes-publish-build.md`: the same
    retention rule and the same section CLI of
    `docs/protocol/mokly-upload.md`. The exposure of that item lasts until
    the user deletes a private directory that a failed publish keeps, and A
    states when that happens.
- **Recommendation:** A. It states, in one home, the behaviour that the tests
  on `origin/main` check and that the decision of 2026-12-02 keeps.
- **Action:** fix after merge, apply A, because the decision of 2026-12-02
  keeps the retention rules of the code, and the sentences are unchanged from
  `origin/main`, outside the scope of the branch.
