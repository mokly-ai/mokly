# Mokly production expect calls need one rule

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-22, from the round 3 review of the branch
  `calummoore/mokly-edit-background-render-olos`, list of problems outside
  the scope, and the checks of its round 4 review.
- **Location:** `crates/mokly-server/src/revision_file.rs:21-22`
  (`RevisionFile::new`) and `crates/mokly-server/src/snapshot.rs:245-247`
  (`encode`), the two calls that the review found.
  `crates/mokly-model/src/readers.rs:182` and
  `crates/mokly-model/src/material.rs:42`, `:53`, `:60`, `:74` and `:81`,
  six calls that a later review named. `Cargo.toml:83-90`, the
  workspace lint tables. `xtask/src/check/rust_commands.rs:167-174`, the
  Clippy stage of the Mokly crates, and `:152-165`, the Clippy run of the
  design matrix target. The shared `rust` skill in the `Firna-AI/skills`
  repository, at `skills/rust/SKILL.md:83` of commit `dcd1662`, which
  forbids `expect` in production code.
- **Reason:** Each listed `expect` guards a state that its encoded types
  cannot reach, so no user meets a panic and no branch waits while the
  choice of the rule waits.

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
    production code. At commit `dcd1662` of `Firna-AI/skills`, line 83 of
    `skills/rust/SKILL.md`, in the section "Errors and panics", says: "Never use `panic!()`, `unwrap()`, or
    `expect()` in production code."
  - On 2026-11-03 the user decided that Mokly checks data once, where it
    enters from outside. `docs/protocol/mokly-component-review-validation.md`
    keeps that decision. #284, commit `055c95981`, applied it: it removed the
    errors for impossible states of same-version output and added about 126
    production `expect` lines in 12 Mokly crates. Its message says that the
    user changes the shared `typescript` and `rust` skills. The `rust` skill
    still forbids `expect`.
  - The two calls that the review found are of this kind.
    `RevisionFile::new` expects a numeric `revision` in every Serve index.
    `encode` expects only Mokly JSON shapes with string map keys. #284
    replaced its `Result` with `InternalError::Model` by this call.
    Since the merge of `main` at `c11dea03e`, `encode` no longer writes the
    HTTP body of a preview render: `crates/mokly-server/src/preview.rs:169`
    encodes it with `canonical::to_string` and returns
    `InternalError::Provider` on a failure.
  - `RevisionFile::new` searches the encoded index for its `revision`. The
    three index sites call it, at `crates/mokly-server/src/snapshot.rs:180`,
    `crates/mokly-server/src/evidence.rs:98` and
    `crates/mokly-server/src/changes.rs:208`. On 2026-11-22, when this item
    was added, each current detail also went through it. Since a
    review fix of #649 on 2026-12-02, `EncodedDetails::encode` at
    `crates/mokly-server/src/detail_encoding.rs:40-46` takes the revision
    range from the shared encoder. It builds the `RevisionFile` of a current
    family file from that range, with no search. A missing range returns
    `EncodeError::Slots`, not a panic.
  - Since 2026-12-09, the message of the `expect` at `revision_file.rs:22`
    says "Serve indexes always encode a numeric revision". Each production
    caller of `RevisionFile::new` passes an encoded Serve index.
  - `mokly-server` has four more production `expect` calls of the same
    kind: `response.rs:65-66`, and `render_request.rs:203-204`, `:209-210`,
    and `:221-222`. The merge of `main` at `c11dea03e` removed the `expect`
    of the preview metadata in `preview.rs`.
  - On 2026-12-02, after the merge of #649, the family file change, into the
    smaller catalogue JSON branch, the Mokly crates other than `mokly-test-support` have 103 production `expect` lines in 59 files of 11 crates. The count
    leaves out the `_tests_` files and the `#[cfg(test)]` items.
  - On 2026-12-09, at the head of the branch
    `calummoore/smaller-json-final-review-fixes-3eob`, the same count gives
    99 production `expect` lines in 55 files of 10 crates.
  - They have no production `unwrap`. On 2026-12-09 the seven `unwrap` calls
    of their source files, at `crates/mokly-sidecar/src/pool_releases.rs:57-60`,
    `crates/mokly-cli/src/serve_return.rs:115-116` and
    `crates/mokly-model/src/bounded_json.rs:66-67`, are in `#[cfg(test)]`
    items. The test-only crate `mokly-test-support` has 1 `expect` line and 13
    `unwrap` lines.
  - When this item was added on 2026-11-22, eight production `expect` lines
    had come after #284.
  - Later cases, from the first review of pull request #768, branch
    `calummoore/smaller-json-milestone-8-records-by-qmnl`, on 2026-12-08.
    The review named six production `expect` calls of `mokly-model` of the
    same kind. It found no input that makes them fail:
    - `crates/mokly-model/src/readers.rs:182`: "the four public reader types
      contain only JSON data and string map keys".
    - `crates/mokly-model/src/material.rs:42`, `:53`, `:60`, `:74` and
      `:81`: the encoding of the tagged props and of the instance, slot,
      historical snapshot and catalogue key preimages, whose messages say
      that these values hold only strings or JSON data.
    - All six are on `main` at `0a83e6a0a` before that branch. There the
      call of `readers.rs` is at line 155.
    - Each of the six guards a `serde_json` encode of a value that holds
      only JSON data or strings, not an invariant of a Serve index. Under
      option B, each needs a type whose encode cannot fail. Under option C,
      each returns a typed encode error to its caller.
  - The `[workspace.lints.clippy]` table at `Cargo.toml:87-90` denies
    `unwrap_used`, `expect_used`, and `panic`. `:85` sets
    `unsafe_code = "forbid"`, and `:84` sets
    `missing_docs = "warn"`. All 31 `mkc-*` crates set
    `[lints] workspace = true`. Of the `mokly-*` crates only `mokly-link`
    sets it, and `xtask` does not.
  - The Mokly Clippy stage, `rust_clippy` at
    `xtask/src/check/rust_commands.rs:167-169`, runs
    `cargo clippy --locked -p mokly-* -p xtask --all-targets -- -D warnings`
    through `mokly_cargo` at `:172-174`. `design_matrix_clippy` at `:152-165`
    lints `mokly-cli` with its `design-matrix` feature under the same
    `-D warnings`.
  - Six Mokly crates hold FFI `unsafe` code in 15 production files.
    `crates/mokly-cli/src/allocator.rs` came on 2026-11-22, and
    `crates/mokly-platform/src/huge_pages.rs` came with #687, commit
    `68a6f6904` of 2026-12-03. The count
    leaves out the debug-only `crates/mokly-cli/src/test_faults/allocator_probe.rs`
    and `mokly-test-support`.
  - Since #750, commit `50a48cbc5` of 2026-12-09,
    `crates/mokly-cli/src/entry.rs:165` and `:213` also hold `unsafe` blocks
    that are not FFI. Each calls `env::remove_var` while only the main thread
    runs, as its `SAFETY` comment says.
  - So a plain opt-in of the workspace lints would also reject that FFI code
    and the two `env::remove_var` blocks.
    Under `-D warnings`, it would also turn `missing_docs` into an error for
    each undocumented public item.
- **Problem:** The shared `rust` skill forbids the `expect` calls that #284
  added under a user decision, and no lint checks either rule in the Mokly
  crates other than `mokly-link`. So each review finds a rule break that the user decided on purpose.
- **Impact if no action:** Each review of the Mokly crates can report these
  calls again, and new calls of both kinds come in with no check.
- **Root question:** Which rule applies to an impossible state of
  same-version output in Mokly production code, and how is it checked?
- **Options:**
  - **A.** Keep each `expect` with the invariant in its message, and change
    the shared `rust` skill to allow it for an impossible state of
    same-version output, as the user said on 2026-11-03. Effort: Small.
  - **B.** Give the invariants types first, such as a record type that always
    holds a revision, and then deny `expect_used`, `unwrap_used`, and `panic`
    crate by crate, as `crates/mkc-mokly-contract/src/lib.rs:4` allows them
    in unit tests. A plain opt-in of the workspace lints also forbids the FFI
    code and fails each undocumented public item. So B denies the three
    Clippy lints without the rest of the table. Effort: Medium.
  - **C.** Return typed errors again. This brings back what #284 removed and
    reverses part of the decision of 2026-11-03. Effort: Medium.
  - **D.** Opt the Mokly crates into the Clippy rules only. It is a new lint,
    so the user decides. Effort: Medium.
    - One way is a lint table in each Mokly manifest, or flags in the Mokly
      Clippy stage.
    - Another way is `[lints] workspace = true`, with `unsafe_code = "deny"`
      and a local allow in each FFI module and at each `env::remove_var`
      block of `crates/mokly-cli/src/entry.rs`. That way also turns on
      `missing_docs`, which `-D warnings` makes an error for each
      undocumented public item.
- **Left out:** Change nothing. Each review would keep finding the same calls.
- **Wider fix:** B. Its types remove the impossible states, so those states
  need no `expect`, and its lint keeps new calls out. D only detects new
  calls, and a structural fix ranks above a detection fix. Both B and D add
  a new lint, so both need the user.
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
  [revision-slot-found-by-search.md](./revision-slot-found-by-search.md), the
  same code. Its option D removes the `expect` of `RevisionFile::new` with
  `revision_range`, because the canonical writer then records the revision
  range while it writes. That gives the typed invariant that option B here
  asks for.
  [rust-module-doc-check.md](./rust-module-doc-check.md), the same lint. Its
  option C turns on a compiler missing-docs lint. One way of D here, a plain
  opt-in with `[lints] workspace = true`, turns on the same `missing_docs`
  lint, so one answer can settle both. B denies only the three Clippy lints,
  so it does not turn on `missing_docs`.
  - [rust-test-only-items.md](./rust-test-only-items.md): the same code. Its option A moves the test-only items out of the product files, among them `synchronize_releases` in `crates/mokly-sidecar/src/pool_releases.rs` and the test-only `impl Wake` in `crates/mokly-cli/src/serve_return.rs`, which hold the `unwrap` calls counted here. Its option B is a lint over product files, as option D here is. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): it records text problems of this item that a later branch fixes. Neither item waits for the other.
  - [failed-stage-spans-report-ok.md](./failed-stage-spans-report-ok.md): the same code. The `EncodeError::Slots` return of `crates/mokly-server/src/detail_encoding.rs:40-46` is one failure that the Serve `detail.build` span reports as `ok`, which that item fixes. Neither item waits for the other.
  - [rust-full-field-pattern-rule.md](./rust-full-field-pattern-rule.md): a weak link, the same shared `rust` skill. Its option B adds a rule for full-field patterns to the section "Architecture" of `rust/SKILL.md`, with an example under "Typing" of `rust/references/architecture.md`, and option A here changes the same skill. One skills pull request can carry both. Neither item waits for the other.
  - [unused-rust-dependency-check.md](./unused-rust-dependency-check.md): a weak link, the same lint table. Its option C adds `unused_crate_dependencies` to `[workspace.lints.rust]` at `Cargo.toml:83-85`, and it gives the same setting to each crate without `[lints] workspace = true`, among them the Mokly crates. One way of D here opts the Mokly crates into that table, so the change that lands second keeps the lint setting of the first. Neither item waits for the other.
  - [folder-records-one-resolved-path.md](./folder-records-one-resolved-path.md): a weak link, the same rule. The cost of its option A counts a branch for a lookup result that cannot be missing, because the `rust` skill forbids `unwrap` and `expect`. A here allows `expect` for an impossible state of same-version output, which can remove that branch. Neither item waits for the other.
  - [serve-size-warning-for-reused-families.md](./serve-size-warning-for-reused-families.md): a weak link, the same code. Its option C adds a size method to the `impl RevisionFile` block of `crates/mokly-server/src/revision_file.rs`, whose `RevisionFile::new` holds the `expect` at lines 21-22 that A here keeps. Neither item waits for the other.
  - [canonical-json-builds-a-value-tree.md](./canonical-json-builds-a-value-tree.md): a weak link, the same code. Its option C changes the canonical encodes whose `expect` calls are at `crates/mokly-static/src/identity.rs:20-21` and `crates/mokly-server/src/snapshot.rs:246-247`. Neither item waits for the other.
- **Recommendation:** A. It follows the decision of 2026-11-03 and changes
  only the skill. B best protects the codebase.
- **Action:** decide after merge, because A changes the shared `rust` skill, a rule that the user merged, on 2026-11-03 the user said that the user changes that skill, and a new lint is the user's choice.
