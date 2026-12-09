# Avoid yanked packages in the cargo-audit tool lock

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-10-29, from PR #225 and its completed plan, which put the
  problem outside the scope of its review.
- **Location:** `.cargo/audit-tool/Cargo.lock:3248`,
  `scripts/verification/rust-audit-tool.mjs:17`, and line 65.
- **Reason:** The tool lock is older than PR #225, and the review found the
  problem outside the diff of that change.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Audit tool:** the `cargo-audit` binary that the repository suite
    builds to check the Rust dependencies for advisories.
  - **Yanked release:** a crate version that its authors withdrew from
    crates.io. Cargo still builds it from an existing lock.
- **Background:**
  - `scripts/verification/rust-audit-tool.mjs:17` pins `cargo-audit` 0.22.2
    with its checksum.
  - The script builds it with the reviewed lock
    `.cargo/audit-tool/Cargo.lock` and `cargo install --locked`, at line 65.
  - That lock pins `tokio` 1.54.0, at `.cargo/audit-tool/Cargo.lock:3248`.
    The review of PR #225 found on 2026-10-28 that this release is yanked.
- **Problem:** The repository suite builds its audit tool with a yanked
  Tokio release.
- **Impact if no action:** The audit tool keeps a dependency that its authors
  withdrew. A defect that caused the yank stays in the tool that checks the
  other dependencies.
- **Root question:** How does the audit tool build from a lock without
  withdrawn releases?
- **Options:**
  - **A.** Update `tokio` in `.cargo/audit-tool/Cargo.lock` to a release that
    is not yanked, and review the lock diff. Effort: Small.
  - **B.** Move to a newer `cargo-audit` release, with its checksum and a new
    reviewed lock. Effort: Small.
  - **C.** Change nothing. Effort: Small.
- **Left out:** A check that fails when the tool lock holds a yanked
  release. It needs the crates.io index during the gate, and a new gate
  needs the user.
- **Wider fix:** None. Updating a tool does not prevent a dependency from being
  yanked later. A new yanked-release check would need approval.
- **Previous examples:** PR #230 updated `pulldown-cmark` on 2026-10-28,
  after a new advisory failed the Rust dependency audit on every branch.
- **Related:** The workspace gate uses `--locked`, so that a stale
  `Cargo.lock` of the workspace fails the gate. This item concerns the
  separate reviewed lock of the audit tool, which already builds with
  `--locked`. The causes and fixes differ.
  `plans/follow-ups/rust-audit-tool-lock-pins-vulnerable-crates.md`: the
  same lock and a shared fix. That item records the advisories of this lock,
  RUSTSEC-2026-0384 of this `tokio` 1.54.0 included, so one reviewed lock
  change can settle both items.
  [unused-rust-dependency-check.md](./unused-rust-dependency-check.md) is a
  weak link: its option B pins and builds a new Rust tool in the same way as
  this audit tool. Neither item waits for the other.
  `plans/follow-ups/workspace-lock-holds-yanked-pin-project-lite.md`: the
  same class in the workspace lock, and a shared fix. Both items leave out a
  check for yanked releases. Its option B updates `pin-project-lite` in both
  locks with option B of
  `plans/follow-ups/rust-audit-tool-lock-pins-vulnerable-crates.md`, which
  also moves the `tokio` 1.54.0 here to 1.54.1.
- **Recommendation:** A. It removes the yanked release with the
  smallest reviewed change.
- **Action:** fix after merge, apply A, because the audit-tool lock lies outside
  the pass-scheduler change that found the yanked dependency.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/parallel-background-pass.md?plain=1#L392).
