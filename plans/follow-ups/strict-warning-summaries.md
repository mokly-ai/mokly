# Align strict-mode warning summaries

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan: user item 186, with more lines from the second delta review.
- **Location:** `docs/protocol/mokly-build-warnings.md:172-176`, the
  section "Strict Mode", `crates/mokly-cli/src/grammar.rs:111`,
  `crates/mokly-cli/src/grammar.rs:137`, `README.md:166`, and each other
  place that the **Problem** lists.
- **Reason:** The Rust rebuild merged with these summaries stale, and the fix
  reaches guides, protocol pages, and the CLI help, so it needs a separate docs
  branch.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Strict mode:** the `--strict` option of `build` and `publish`, which
    fails the command when it counts a build warning.
  - **`base-dependencies` warning:** the warning that a base install fell
    back to the working tree, or that governing inputs of dependency
    directories changed.
- **Background:** Strict mode and its one rule are as follows.
  - On 2026-10-23 the user decided that no `base-dependencies` warning fails
    `--strict`, and `421d604d` applied it.
  - The Strict Mode section of `docs/protocol/mokly-build-warnings.md` is the
    one home of that exception. It says that strict mode counts every producer
    except `base-dependencies`.
  - The record also named `docs/architecture/build-pipeline.md:114`. That page
    later merged into `docs/architecture/rust-core.md` without this summary.
- **Problem:** Short summaries elsewhere still say that every warning
  fails. They are at:
  - `README.md:166` and `:173`, and `docs/guides/start/build.md:52`.
  - `docs/guides/cli/check.md:16`, `docs/guides/cli/build.md:26`, and
    `docs/guides/cli/publish.md:33` and `:105-106`.
  - `docs/guides/cli/serve.md:70`, `docs/guides/authoring/screens.md:236`,
    and `docs/guides/cli/options-and-exit-status.md:34` and `:51-52`.
  - `docs/protocol/mokly-upload.md:83`, `docs/protocol/README.md:19`, and
    `docs/protocol/mokly-export.md:37`, `:131`, and `:196`, in the sections
    [Command](../../docs/protocol/mokly-export.md#command),
    [Output Transaction](../../docs/protocol/mokly-export.md#output-transaction),
    and [Publish](../../docs/protocol/mokly-export.md#publish).
  - `docs/protocol/mokly-runtime.md:103`, `docs/protocol/mokly-package.md:92`,
    and `docs/protocol/mokly-terminal-help.md:84` and `:120`.
  - `examples/basic/specs/design/library/README.md:228-229`, and
    `docs/protocol/cloud/mockup-links-and-flows.md:19-20`, which says that
    warnings must be fixed in source under `--strict`.
  - The CLI help in `crates/mokly-cli/src/grammar.rs:111` and `:137`. The
    `publish` help says "Fail on every build warning before uploading.".
- **Impact if no action:** A user can expect a failed exit when only a
  `base-dependencies` warning exists.
- **Root question:** How should each summary of strict mode stay true to
  its one rule?
- **Options:**
  - **A.** Name the exception, or link to Strict Mode, in each summary that
    states the rule. Effort: Small.
  - **B.** Remove the rule from the summaries, and keep one linked home for
    it. Effort: Small.
- **Left out:** Changing strict behaviour is a separate product decision.
  Only two distinct approaches exist: correct each summary, or remove it.
- **Wider fix:** None. The `documentation` skill already requires one home
  for a rule and summaries that agree with it.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/package-page-counts-two-cli-verbs.md`: the same
    paragraph of `docs/protocol/mokly-package.md`, and the same kind of
    problem, a short summary that disagrees with the rule that it sums up.
    That item corrects the count "`serve` and `build` are the two verbs." at
    line 91, the sentence before the summary at line 92. Neither item waits
    for the other.
  - `plans/follow-ups/connect-members-guide.md`: a weak link. Its option C
    and its task change the options table of
    `docs/guides/cli/options-and-exit-status.md`, whose rows this item edits.
- **Recommendation:** A. It keeps the useful summaries and makes each one
  true.
- **Action:** fix after merge, apply A, because the user decision of 2026-10-23
  already changed the rule, and each summary only follows it.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L6438).
