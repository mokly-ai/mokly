# Align strict-mode warning summaries

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan: user item 186, with more lines from the second delta review.
- **Location:** "Strict Mode" in `docs/protocol/mokly-build-warnings.md`,
  `crates/mokly-cli/src/grammar.rs:111` and `:137`, `README.md:166`, and
  the other summaries in **Problem**.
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
  fails. On 2026-12-02 they are at:
  - `README.md:166` and `:173`, and `docs/guides/start/build.md:52`.
  - `docs/guides/cli/check.md:16`, `docs/guides/cli/build.md:26`, and
    `docs/guides/cli/publish.md:33` and `:105-106`.
  - `docs/guides/cli/serve.md:70`, `docs/guides/authoring/screens.md:236-237`,
    and `docs/guides/cli/options-and-exit-status.md:34` and `:51-52`.
  - `docs/protocol/mokly-upload.md:83` and the [Command](../../docs/protocol/mokly-export.md#command)
    and [Output Transaction](../../docs/protocol/mokly-export.md#output-transaction)
    sections of `docs/protocol/mokly-export.md`.
  - `docs/protocol/mokly-package.md:91`, and
    `docs/protocol/mokly-terminal-help.md:84` and `:120`.
  - `examples/basic/specs/design/library/README.md:349-350`.
  - `docs/protocol/cloud/mockup-links-and-flows.md:18-19`: "Every build,
    validation and publish that this repository runs uses `--strict`, so
    both errors and warnings must be fixed in source." A `base-dependencies`
    warning never fails a strict run, as
    `docs/protocol/cloud/preview-capture.md:18` says for the captures of this
    repository.
  - The CLI help in `grammar.rs`. The `publish` help at line 137 says "Fail
    on every build warning before uploading.".
  - On 2026-12-02, the second fix round of the review of the branch
    `calummoore/smaller-json-milestone-7-family-files-jxf1` corrected three
    summaries that this list held. `docs/protocol/README.md:18-20` and the
    Publish section of `docs/protocol/mokly-export.md`, at lines 239-240, now
    say that a strict run stops installation and upload on a counted warning.
    `docs/protocol/mokly-runtime.md:102-103` says that a counted warning
    fails the command before installation. Each links the Strict Mode rule, so
    they no longer drift, and this list drops them.
  - On 2026-12-02 this list also gained
    `docs/guides/cli/options-and-exit-status.md:34`, whose table says that
    `--strict` requires a warning-free build.
- **Impact if no action:** A user can expect a failed exit when only a
  `base-dependencies` warning exists.
- **Root question:** How should each summary of strict mode stay true to
  its one rule?
- **Options:**
  - **A.** Name the exception, or link to Strict Mode, in each summary that
    states the rule. Effort: Small.
    - Nine summaries of the list are in seven guides under `docs/guides`.
      The guides ship in the npm package, as `packages/mokly/package.json:30`
      and `docs/README.md:17` say. No guide links a protocol page, and no
      guide names the code `base-dependencies`. So in a guide, A names the
      exception in words, as `docs/guides/cli/build.md:62-65` already does:
      "A base dependencies warning is the exception".
    - On a protocol page, in the README, and in the design library README,
      A links to Strict Mode, as `docs/protocol/README.md:18-20` does.
    - In the CLI help of `grammar.rs` and its copy in
      `docs/protocol/mokly-terminal-help.md`, A names the exception in words,
      because the help shows no link.
  - **B.** Remove the rule from the summaries, and keep one linked home for
    it. Effort: Small.
- **Left out:** Changing strict behaviour is a separate product decision.
  Only two distinct approaches exist: correct each summary, or remove it.
- **Wider fix:** None. The `documentation` skill already requires one home
  for a rule and summaries that agree with it.
- **Previous examples:** On 2026-12-02, the second fix round of the review of
  the branch `calummoore/smaller-json-milestone-7-family-files-jxf1`
  corrected three summaries of this class: `docs/protocol/README.md:18-20`,
  `docs/protocol/mokly-export.md:239-240`, and
  `docs/protocol/mokly-runtime.md:102-103`.
  [deployment-trigger-rule-copied.md](./deployment-trigger-rule-copied.md)
  records another rule that several pages restate.
- **Related:**
  [input-failures-discard-warnings.md](./input-failures-discard-warnings.md):
  the same section. Its option D rewrites the Strict Mode section of
  `docs/protocol/mokly-build-warnings.md`, the one home that each summary
  here follows. Its option B moves the strict decision after assembly, still
  before installation or upload. A summary that links Strict Mode follows
  either change. A summary that restates the rule must then change too.
- **Recommendation:** A. It keeps the useful summaries and makes each one
  true.
- **Action:** fix after merge, apply A, because the user decision of 2026-10-23
  already changed the rule, and each summary only follows it.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L6438).
