# Mokly production expect calls need one rule

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-22, from the round 3 review of the branch
  `calummoore/mokly-edit-background-render-olos`, list of problems outside
  the scope, and the checks of its round 4 review. Updated on 2026-12-09
  from the round 1 review of the branch
  `calummoore/mokly-connect-580-a-structured-7nau`, list of problems outside
  the scope: the `expect` of `location` in `mokly-sidecar`.
- **Location:** `crates/mokly-server/src/revision_file.rs:21`
  (`RevisionFile::new`) and `crates/mokly-server/src/snapshot.rs:246`
  (`encode`), the two calls that the review found;
  `crates/mokly-sidecar/src/request_display.rs:107-115` (`location`), a call
  of the same kind that a later review found; `Cargo.toml:79-88`, the
  workspace lint tables; `rust_clippy` at
  `xtask/src/check/rust_commands.rs:167-168`, the Clippy stage of the Mokly
  crates; and the shared `rust` skill in the `Firna-AI/skills`
  repository, which forbids `expect` in production code.
- **Reason:** The rule that applies is the shared `rust` skill, which the user
  said on 2026-11-03 that the user changes, and a new lint is the user's
  choice.

- **Source:** Review.
- **Category:** Repository rule.
- **Terms:**
  - **Same-version output:** data that Mokly's own code of the same version
    produced, such as a Serve index or an entry detail that the core encodes.
  - **Workspace lints:** the `[workspace.lints]` tables of the root
    `Cargo.toml`, which a crate uses only when its manifest sets
    `[lints] workspace = true`.
- **Background:**
  - The shared `rust` skill forbids `panic!`, `unwrap`, and `expect` in
    production code.
  - On 2026-11-03 the user decided that Mokly checks data once, where it
    enters from outside. `docs/protocol/mokly-component-review-validation.md`
    keeps that decision. #284, commit `055c95981`, applied it: it removed the
    errors for impossible states of same-version output and added about 126
    production `expect` lines in 12 Mokly crates. Its message says that the
    user changes the shared `typescript` and `rust` skills. The `rust` skill
    still forbids `expect`.
  - The two calls that the review found are of this kind.
    `RevisionFile::new` expects a numeric `revision` in every Serve index and
    current detail. `encode` expects only Mokly JSON shapes with string map
    keys; #284 replaced its `Result` with `InternalError::Model` by this call.
    `encode` also writes the HTTP body of a preview render
    (`crates/mokly-server/src/preview_route.rs:110`), not only a publication.
  - `location` in `crates/mokly-sidecar/src/request_display.rs:107-115`
    splits a definition handle at its last `#` with `rsplit_once('#')`, and
    calls `expect` with the message "sidecar definition handles contain the
    module and export separator". It builds the text of a `renderStory`,
    `renderPage`, `renderScreen` or `renderComponent` request in a sidecar
    diagnostic; `render` at `request_display.rs:92-94` calls it for the last
    two. The handle is Mokly's own: the core builds the request from the
    definition handle, for example at
    `crates/mokly-render/src/render_call.rs:59-61`. `origin/main` has the
    same call. A handle without `#` would panic while Mokly formats a
    diagnostic, not give one.
  - `mokly-server` has five more production `expect` calls of the same
    kind: `response.rs:66`, `preview.rs:136`, and `render_request.rs:183`,
    `:189`, and `:201`. On 2026-12-09, the Mokly crates have about 106
    production `.expect(` lines in 58 files of 10 crates, and
    `mokly-test-support/src` has 1 more. Each `.unwrap()` under their `src`
    folders is test code, such as a `#[cfg(test)]` helper.
  - `Cargo.toml:86-88` already denies `unwrap_used`, `expect_used`, and
    `panic` for Clippy, and `:83` sets `unsafe_code = "forbid"`. All 31
    `mkc-*` crates set `[lints] workspace = true`, and so does
    `crates/mokly-link/Cargo.toml:9-10`. No other `mokly-*` crate and not
    `xtask` sets it, and the Clippy stage of the Mokly crates passes only
    `-D warnings`.
  - Six Mokly crates hold FFI `unsafe` code in 17 production files, so a plain
    opt-in of the workspace lints would also reject that code.
- **Problem:** The shared `rust` skill forbids the `expect` calls that #284
  added under a user decision, and no lint checks either rule in the Mokly
  crates. So each review finds a rule break that the user decided on purpose.
- **Impact if no action:** Each review of the Mokly crates can report these
  calls again, and new calls of both kinds come in with no check.
- **Root question:** Which rule applies to an impossible state of
  same-version output in Mokly production code, and how is it checked?
- **Options:**
  - **A.** Keep each `expect` with the invariant in its message, and change
    the shared `rust` skill to allow it for an impossible state of
    same-version output, as the user said on 2026-11-03. Cost: no check
    stops a new `expect` outside that case, so each review still reads each
    new call by hand. Effort: Small.
  - **B.** Give the invariants types first, such as a record type that always
    holds a revision, and then deny `expect_used`, `unwrap_used`, and `panic`
    crate by crate, as `crates/mkc-mokly-contract/src/lib.rs:4` allows them
    in unit tests. Cost: each of the about 106 calls needs a type or a
    typed error first, and the change reaches 10 crates. Effort: Medium.
  - **C.** Return typed errors again. This brings back what #284 removed and
    reverses part of the decision of 2026-11-03. Effort: Medium.
  - **D.** Opt the Mokly crates into the Clippy rules only: a lint table in
    each Mokly manifest, `unsafe_code = "deny"` with a local allow in each FFI
    module, or flags in the Mokly Clippy stage. It is a new lint, so the user
    decides. Effort: Medium.
- **Left out:** Change nothing. Each review would keep finding the same calls.
- **Wider fix:** D, which needs the user. It is the only option whose
  check stops each new `expect` call in the Mokly crates, whichever rule
  applies; B adds the same denials only after the types exist.
- **Previous examples:**
  [record-release-expect.md](./record-release-expect.md): three `expect`
  calls in `crates/mokly-sidecar/src/pool_releases.rs`, which #284 also
  added.
- **Related:** [record-release-expect.md](./record-release-expect.md), the
  same rule and the same commit. Its release work waits for the answer of
  this item.
  [log-text-states-unsettled-outcome.md](./log-text-states-unsettled-outcome.md)
  also changes `skills/rust/SKILL.md` with its option B, so one skills branch
  can carry both rules.
  [unused-rust-dependency-check.md](./unused-rust-dependency-check.md): the
  same workspace lint table. Its option C turns on a lint in
  `[workspace.lints.rust]` and gives the crates without
  `[lints] workspace = true` the same setting, which matches option D here.
  One answer of the user can settle both. Neither item waits for the other.
- **Recommendation:** A. It follows the decision of 2026-11-03 and needs no
  code change. B best protects the codebase.
- **Action:** ask the user, because the user said on 2026-11-03 that the user
  changes the shared `rust` skill, and a new lint is the user's choice.
