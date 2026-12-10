# Copies by hand can drop the scripts-off flag

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-11-01, from the branch
  `conductor/rust-rebuild-150-base-install-scripts-and-managers`, the wider
  fix of finding 2 of its first review.
- **Location:** `PreparedBase` and `BasePreparationError` at
  `crates/mokly-compare/src/base_render.rs:50` to line 81, `BaseRequest` at
  `crates/mokly-compare/src/base_render.rs:118-134`, `BaseProvider::prepare`
  at `crates/mokly-compare/src/base_render.rs:155`,
  `crates/mokly-compare/src/base_classification.rs:131` to line 259, with
  `base_error` at lines 253-259,
  `BuildBase::pass_error` at `crates/mokly-compare/src/base_for_build.rs:102-113`,
  `StaticBase::admit` at `crates/mokly-cli/src/changes_static.rs:19-32`,
  `scripts_off` at `crates/mokly-cli/src/changes_base.rs:57`, `:95-98`,
  `:147-149`, and `:224`, `BasePreparationError::new` at
  `crates/mokly-cli/src/changes_base.rs:65` and `:69`,
  `crates/mokly-cli/src/base_render_admission.rs:16` to line 39, and
  `crates/mokly-cli/src/serve_changes_base.rs:163` and `:170`.
- **Reason:** On 2026-10-29 the user kept this wider fix out of the pull
  request that added the flag, and applied the direct fix there.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Tier two:** `Tier::Installed` at `crates/mokly-compare/src/dependency_types.rs:17`,
    the private install of the base dependencies in the Mokly cache.
  - **Scripts-off flag:** the `scripts_off` boolean. It is true only when a
    tier-two install supplied the base dependencies with lifecycle scripts
    off. It decides whether a base failure gets the scripts hint.
  - **Scripts hint:** the sentence that names `review.baseInstallScripts`
    and `--base-install-scripts` after a base failure.
  - **Base provider:** an implementation of the `BaseProvider` trait in
    `crates/mokly-compare/src/base_render.rs`. `NativeBase` prepares the
    base. `AttemptBase` in `mokly-cli` wraps another provider.
  - **`BaseRequest`:** the input of `BaseProvider::prepare`.
    `Changes::prepare_selected_base` builds it for each fresh base
    preparation, in Serve's classification and in the base preparation of a
    build.
- **Background:**
  - A tier-two install keeps the lifecycle scripts off unless the user turns
    them on.
  - On 2026-10-28 the user chose that `Error::Base` carries a typed
    scripts-off flag. One helper adds the scripts hint to every base failure
    after a scripts-off tier-two install, also to render failures in
    capture.
  - `NativeBase::prepare` in `crates/mokly-cli/src/changes_base.rs` computes
    the flag after the dependency install, at lines 147-149.
  - The flag travels in each provider result: `PreparedBase` on success and
    `BasePreparationError` on failure. Both are public types in
    `base_render.rs`. A kept base holds the flag in `KeptBase`, in
    `crates/mokly-compare/src/base_retention.rs`, so a failure of a reuse gets
    the same hint.
  - Until 2026-11-19, `StaticBase` in `changes_static.rs` and `AttemptBase`
    in `serve_changes_base.rs` copied the flag from the result of their inner
    provider into their own result. `AttemptBase` still does, at lines 163
    and 170.
  - On 2026-11-19 the miss-first base capture branch made `StaticBase` an
    admission policy. It implements `BaseRenderAdmission` in
    `crates/mokly-cli/src/base_render_admission.rs`, and it only verifies the
    source evidence of `build` and `publish`. `NativeBase` calls the policy
    after base graph preparation.
  - Since 2026-12-06, commit `ddb4bd310` of #734, `StaticBase` writes its own `admit`, which verifies the
    evidence and starts no early render. It copies the flag into the
    `PreparedBase` or the `BasePreparationError` by hand, as the provided
    method does.
  - The provided method `BaseRenderAdmission::admit` puts the flag into the
    `PreparedBase` or the `BasePreparationError` that it returns.
    `NativePhases::admit` of `NativeBase` passes the flag to the admission and
    returns its result, at `changes_base.rs:54-60`.
  - `NativeBase` copies the flag into a `BasePreparationError` at
    `changes_base.rs:98` and into a `PreparedBase` at line 224. It builds an
    error with a false flag at lines 65 and 69, before any install.
  - In Serve, `Changes::classify` copies the flag onto each `Error::Base` that
    it builds, through `base_error` in
    `crates/mokly-compare/src/base_classification.rs`: a preparation failure,
    a capture failure, a failed keep, and four paths for a source failure.
  - Since the same commit of 2026-12-06, a build captures no base. Its base preparation shares
    the preparation and source failures of `Changes::prepare_selected_base`.
    `BuildBase::pass_error`, in `crates/mokly-compare/src/base_for_build.rs`,
    copies the flag onto each base failure of the view pass.
  - `Changes::prepare_selected_base` already reads source failures through
    `HistoricalSources.failures` after `prepare` returns, for Serve and for a
    build. The flag can use the same kind of channel.
  - On 2026-10-29 the user applied option E in the pull request that added
    the flag. Its tests sent a true flag through each copy that existed then.
    Since 2026-12-06, `BuildBase::pass_error` copies the flag, at
    `crates/mokly-compare/src/base_for_build.rs:102`, and no test sends a
    true flag through it. The tests of `StaticBase::admit` send a true flag.
  - The tests of the providers are in `crates/mokly-cli/src/_tests_/`, in
    `changes_base_tests.rs`, `changes_base_success_tests.rs`,
    `changes_static_tests.rs`, and `serve_changes_base_tests.rs`. The test
    `native_base_reports_scripts_off_after_a_tier_two_install`, at line 40 of
    `changes_base_tests.rs`, covers the copy at `changes_base.rs:98`.
  - The tests of `Changes::classify` are in
    `crates/mokly-compare/src/_tests_/`, in `base_render_failures_tests.rs`,
    `base_selection_tests.rs`, `base_classification_tests.rs`, and
    `base_reuse/lifecycle_tests.rs`.
  - The same day the user kept the wider fix, D, out of that pull request,
    for work after the merge.
- **Problem:** Each provider wrapper, the admission step, and each
  `Error::Base` construction copy the flag by hand. A new wrapper or a new failure path can drop the
  flag, and only a new test would catch it.
- **Impact if no action:** A later base provider or failure path can lose
  the scripts hint for its failures. The tests cover only some of the copies
  that exist now, and no test covers the copy of `BuildBase::pass_error`.
- **Root question:** How does every base failure get the scripts-off state,
  also through a provider wrapper that does not exist yet?
- **Options:**
  - **A.** Add an `AttemptBase` test whose inner provider returns a true
    flag. The `NativeBase` success path stays untested. Effort: Small.
  - **B.** Do A. Also add a `NativeBase` test that prepares a sidecar base
    after a tier-two install with scripts off, and assert a true flag.
    Effort: Medium.
  - **C.** Do B. Also give `PreparedBase` two public methods that keep the
    flag: one replaces the generation, and one makes a
    `BasePreparationError`. Make `BaseRenderAdmission::admit`,
    `StaticBase::admit`, and `AttemptBase` use them.
    The public `mokly-compare` API changes, and code changes in both
    packages. A wrapper can still build a wrong flag by hand, because the
    fields and the constructor stay public. Effort: Large.
  - **D.** Record the scripts-off state once, in a write-once field of
    `BaseRequest`. `NativeBase` sets it where it computes the flag.
    `Changes::prepare_selected_base` reads it after `prepare` returns, and
    every `Error::Base` uses it, in Serve's classification and in the view
    pass of a build. The provider result becomes `Result<PreparedBase>`.
    `PreparedBase` keeps the generation and the freshness evidence, and its
    copied `scripts_off` field goes away. `BasePreparationError` and the
    copies in `BaseRenderAdmission::admit`, `StaticBase::admit`, `NativeBase`,
    and `AttemptBase` also go away. `KeptBase` and `BuildBase` keep
    the same shared write-once record in place of the flag that they hold
    today, so a later failure of a reuse or of the view pass reads that
    record. So D still removes each copy of the
    flag. The request type gets a field that `NativeBase` writes through a
    shared reference. The public `mokly-compare` API changes, and the change
    spans two packages. Effort: Large.
  - **E.** Do B. Also send a true flag through the third arm of
    `StaticBase`, which then wrapped the provider, and the source failure
    paths of `Changes::classify`, and assert it each time. The change is test code only. The pull request that added the
    flag applied E. Effort: Medium.
  - **F.** Do E. Also add the two flag-keeping methods of C as private
    functions in `mokly-cli`, and make `BaseRenderAdmission::admit`,
    `StaticBase::admit`, and `AttemptBase` use them. The public API stays the same. A wrapper can still build a wrong
    flag by hand. Effort: Medium.
- **Left out:**
  - One chain test over the real provider stack. It needs the same
    `NativeBase` success mocks as B, and the tests of E already pin each
    hand-off.
  - Private `PreparedBase` fields that force the use of C. `NativeBase` is in
    `mokly-cli`, so the constructor must stay public.
- **Wider fix:** D. It removes every copy, so no wrapper or `Error::Base`
  construction can drop the flag, also in a later wrapper.
- **Previous examples:** A review of the scripts opt-in on 2026-10-21 found
  that no test checked when the hint appears.
- **Related:**
  - `plans/follow-ups/static-evidence-callback-boundary.md` studies where the
    static evidence check of the admission policy runs. A fix of either item
    touches `BaseRenderAdmission::admit` and the error path of `NativeBase`.
  - A weak link: `plans/follow-ups/build-error-static-converted-by-hand.md`
    lists the `map_err` call of `StaticBase::admit` at
    `crates/mokly-cli/src/changes_static.rs:25` among the calls that break
    the error rules of the `rust` skill, and leaves it. Neither item waits
    Option B of that item replaces the `tree` fixture of the same file with
    one shared helper. No option of either item depends on the other.
    for the other.
  - A weak link: `plans/follow-ups/rich-base-diagnostics-width.md` keeps the
    rich scripts hint line whole, the hint that the flag here selects.
    Neither item waits for the other.
  - [scripts-mode-remaining-copies.md](./scripts-mode-remaining-copies.md):
    the same class, hand copies of the scripts state. Its option C changes
    the `ChangesService::classify` trait in
    `crates/mokly-compare/src/base_render.rs`, the file of the
    `BaseProvider` types that D here changes. The change that lands second
    adapts. Neither item waits for the other.
  - [scheduler-defaults-hide-missing-forwards.md](./scheduler-defaults-hide-missing-forwards.md):
    a weak link, the same class. There a wrapper can drop a forward, and no
    test fails, as a wrapper here can drop the flag. The fixes share no
    code. Neither item waits for the other.
  - [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md):
    a weak link. It names this item as history, for the pointers that it
    corrected here on 2026-12-03. Neither item waits for the other.
- **Recommendation:** D. One record of the flag removes the copies that the
  tests of E now guard one by one.
- **Action:** fix after merge, apply D, because on 2026-10-29 the user kept D out of the pull request that added the flag, and D changes only the code structure, with no new requirement, gate, or rejection.
