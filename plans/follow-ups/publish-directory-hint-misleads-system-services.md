# The publish directory hint misleads `SYSTEM` services

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-publish-memory-headroom-ec6m`, review round 1: a
  problem outside the scope that the check of finding 5, "Upload contract
  misstates Windows temporary paths", found.
- **Location:**
  - `crates/mokly-cli/src/codes.rs:68-72`: the headline and the hint of
    `Code::PublishDirectory`.
  - `crates/mokly-cli/src/publication/error.rs:50-52`: the text of
    `Error::Directory`.
  - `crates/mokly-cli/src/publish_errors.rs:118-126`: the code that prints the
    headline, the temporary root, and the hint.
  - `docs/protocol/mokly-terminal-errors.md:188-193`: the rule for the
    allocation failure, with the hint at line 190.
  - The tests that assert the hint: `crates/mokly-cli/tests/publish_tests.rs`,
    `crates/mokly-cli/src/_tests_/publish_errors_tests.rs`, and line 7 of the
    snapshot
    `crates/mokly-cli/src/_tests_/snapshots/mokly_cli__publish_errors__publish_errors_tests__rich_directory_errors_show_the_root_and_windows_recovery_once.snap`.
- **Reason:** Each option except A changes the hint that
  `docs/protocol/mokly-terminal-errors.md` states, and the decision of
  2026-12-02 covers only the upload contract.

- **Source:** Review.
- **Category:** UX wording.
- **Terms:**
  - **Allocation failure:** the `export-invalid` error of `publish` when it
    cannot create its private build directory.
  - **`SYSTEM`:** a built-in Windows account that runs services and scheduled
    tasks.
  - **`GetTempPath2`:** the Windows function that gives the temporary
    directory of a process. Rust `std::env::temp_dir()` uses it on Windows.
- **Background:**
  - The allocation failure prints the plain line "[mokly/export-invalid] The
    publish build directory could not be prepared. Temporary root: {path}. Set
    TMPDIR, or TMP on Windows, to a writable directory outside the checkout."
    Rich output gives the same headline, the temporary-root detail, and the
    same hint once.
  - `docs/protocol/mokly-terminal-errors.md`, at line 190, requires that the
    line "says to set `TMPDIR`, or `TMP` on Windows, to a writable directory
    outside the checkout". The same text is on `origin/main`.
  - On Windows, `std::env::temp_dir()` of Rust 1.98.1 uses `GetTempPath2W`,
    or `GetTempPathW` on a Windows without it. `GetTempPath2` exists on
    Windows 11, on Windows Server 2022, and, with the updates of March 2025,
    on Windows 10 version 1607 and Windows Server 2016 and later.
  - For a normal process, `GetTempPath2` reads `TMP`, then `TEMP`, then
    `USERPROFILE`, and then gives the Windows directory.
  - For a process that runs as `SYSTEM`, it gives `C:\Windows\SystemTemp`, or
    the value of the `SystemTemp` variable when that is set. It ignores `TMP`
    and `TEMP`. Microsoft gives this rule in the remarks of `GetTempPath2`.
  - In the same remarks, Microsoft asks that `SystemTemp` name only a
    directory that only `SYSTEM` and administrators can open. A short hint
    that tells an operator to set `SystemTemp` does not carry that condition.
  - An example of such a process is a CI runner that runs as a Windows
    service under the `SYSTEM` account.
  - `SYSTEM` can write to `C:\Windows\SystemTemp`. So a `SYSTEM` process gets
    the allocation failure only in a rare case: a `SystemTemp` value that
    names an unusable directory, a full disk, or a checkout inside that
    directory.
  - On 2026-12-02 the performance orchestrator, under the delegation of Cal,
    chose that the upload contract names the temporary-directory lookup of the
    operating system on Windows, with a link to the rules of `GetTempPath2`,
    because a `SYSTEM` process ignores `TMP` and `TEMP`. It rejected two other
    texts: a description of both rules in the contract, and a change that
    reads `TMP` and `TEMP` before the lookup.
  - Nobody ran `publish` as `SYSTEM`. The rule comes from the documentation of
    Microsoft and of Rust.
- **Problem:** The hint tells a Windows user to set `TMP`. A `publish` that
  runs as `SYSTEM` ignores `TMP`, so the next run fails in the same way.
- **Impact if no action:** An operator of a Windows service sets `TMP`, as the
  hint says, and gets the same error again. The operator must find the
  `SystemTemp` rule without help.
- **Root question:** How does the allocation failure tell each user the
  setting that moves the temporary directory of the process?
- **Options:**
  - **A.** Change nothing. The hint stays wrong only for a `SYSTEM` process.
    Effort: Small.
  - **B.** One hint with no variable: "Set the temporary directory of the
    operating system to a writable directory outside the checkout." It
    follows the decision of 2026-12-02 for the contract, but a Unix user no
    longer sees the name `TMPDIR`. Effort: Small.
  - **C.** One hint that names all three settings: "Set TMPDIR, or TMP on
    Windows, to a writable directory outside the checkout. A Windows service
    that runs as SYSTEM reads SystemTemp instead." It is right for each
    account, but each user reads a longer hint. Effort: Small.
  - **D.** One hint for each platform. On Unix: "Set TMPDIR to a writable
    directory outside the checkout." On Windows: "Set TMP to a writable
    directory outside the checkout. A service that runs as SYSTEM reads
    SystemTemp instead." Each user reads only the settings of the platform.
    Cost: two texts, their tests, and a contract sentence that names both.
    Effort: Small.
  - **E.** On Windows, check whether the process runs as `SYSTEM`. Only then
    give a hint for `SystemTemp`, which can also give the condition of
    Microsoft for that directory. The hint of a normal user stays short.
    Cost: Windows code that reads the account of the process, for one rare
    case. Effort: Medium.
- **Left out:**
  - Read `TMP` and `TEMP` before the lookup on Windows, so that the hint
    becomes true. It breaks the decision of 2026-12-02, and it moves a
    `SYSTEM` process out of `C:\Windows\SystemTemp`, which Windows protects
    against path-redirection attacks.
  - A link to the rules of `GetTempPath2` in the hint. It is a detail that C,
    D, or E can add, not a separate answer. No hint of the terminal errors
    contract prints a link today.
- **Wider fix:** None. The decision of 2026-12-02 leaves the lookup to the
  operating system, so Mokly cannot name the setting that the lookup read.
- **Previous examples:**
  - The upload contract named `TMP` or `TEMP` on Windows until the decision
    of 2026-12-02 replaced them with the lookup of the operating system.
  - `plans/follow-ups/unsupported-version-message-blames-service.md`:
    another error text of `publish` that sends the user to the wrong cause.
- **Related:**
  - `plans/follow-ups/authored-file-failure-answer.md`: the same hint text.
    Its options C and D give a failure of the temporary storage of Serve the
    hint of the allocation failure. When this item changes the hint, those
    options copy the new text.
  - `plans/follow-ups/publish-private-directory-mode-unchecked.md`: the same
    code. Its options D and G add a reason, a hint, or a warning beside the
    hint that this item changes, in `crates/mokly-cli/src/codes.rs` and
    `crates/mokly-cli/src/publish_errors.rs`. One change can write both
    texts.
  - `plans/follow-ups/windows-shared-tmp-exposes-publish-build.md`: the same
    lookup of `GetTempPath2`, its rule for `SYSTEM`, and the decision of
    2026-12-02 on the upload contract. A Windows text of that item must not
    tell a `SYSTEM` service to set `TMP` either.
  - `plans/follow-ups/yarn-wrapper-inside-checkout.md` and
    `plans/follow-ups/git-scratch-inside-checkout.md`: their options A and E
    refuse a setup with this hint, so a change of the hint here also changes
    that refusal.
  - `plans/follow-ups/branch-name-error-names-wrong-input.md`: the same
    file, `crates/mokly-cli/src/publish_errors.rs`, and the same class, a
    `publish` error that names the wrong cause. A branch name that breaks
    the text rule of the upload metadata fails with a hint to set
    `--repository`, which does not help. Neither item waits for the other.
  - `plans/follow-ups/connect-refusal-names-no-wsl.md`: a weak link. It
    changes the hint of `connect-unsupported-platform` in the same table of
    `crates/mokly-cli/src/codes.rs` and
    `docs/protocol/mokly-terminal-errors.md`, and it ends that plain line with
    the hint, as the plain line here ends with its recovery.
- **Recommendation:** D. Each user reads only the settings of the platform,
  the Unix hint gets shorter, and the Windows hint names `SystemTemp` without
  an order to set it.
- **Action:** ask the user, because each option except A changes the hint
  that `docs/protocol/mokly-terminal-errors.md` states, and no rule settles
  the choice between these correct texts.
