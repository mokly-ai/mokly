# Align strict-mode warning summaries

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan: user item 186, with more lines from the second delta review.
- **Location:**
  - The rule: the section Strict Mode of
    `docs/protocol/mokly-build-warnings.md:175`.
  - The CLI help: `crates/mokly-cli/src/grammar.rs:111` and `:137`, and its
    copy at `docs/protocol/mokly-terminal-help.md:84` and `:120`.
  - The README and the guides: `README.md:166` and `:173`,
    `docs/guides/start/build.md:52`, `docs/guides/cli/check.md:16`,
    `docs/guides/cli/build.md:26`, `docs/guides/cli/publish.md:33` and
    `:105-106`, `docs/guides/cli/serve.md:70`,
    `docs/guides/authoring/screens.md:236-237`, and
    `docs/guides/cli/options-and-exit-status.md:34` and `:51-52`.
  - The protocol pages: `docs/protocol/mokly-upload.md:84-85`,
    `docs/protocol/mokly-export.md:37-40`,
    `docs/protocol/mokly-package.md:91-92`, and
    `docs/protocol/cloud/mockup-links-and-flows.md:18-19`.
  - The design library: `examples/basic/specs/design/library/README.md:353-354`.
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
  - `docs/protocol/mokly-upload.md:84-85`, and the
    [Command](../../docs/protocol/mokly-export.md#command) section of
    `docs/protocol/mokly-export.md`, at lines 37-40.
  - `docs/protocol/mokly-package.md:91-92`, and
    `docs/protocol/mokly-terminal-help.md:84` and `:120`.
  - `examples/basic/specs/design/library/README.md:353-354`.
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
    summaries that this list held. `docs/protocol/README.md:19` and the
    Publish section of `docs/protocol/mokly-export.md`, at lines 202-203, now
    say that a strict run stops installation and upload on a counted warning.
    `docs/protocol/mokly-runtime.md:113-115` says that a counted warning
    fails the command before installation. Each links the Strict Mode rule, so
    they no longer drift, and this list drops them.
  - The Output Transaction section of `docs/protocol/mokly-export.md`, at
    lines 132-135, also says "a counted warning" and links the Strict Mode
    rule. So this list drops it too.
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
      and `docs/README.md:19` say. No guide links a protocol page, and no
      guide names the code `base-dependencies`. So in a guide, A names the
      exception in words, as `docs/guides/cli/build.md:71-73` already does:
      "A base dependencies warning is the exception".
    - On a protocol page, in the README, and in the design library README,
      A links to Strict Mode, as `docs/protocol/README.md:19` does.
    - In the CLI help of `grammar.rs` and its copy in
      `docs/protocol/mokly-terminal-help.md`, A names the exception in words,
      because the help shows no link.
    - Cost: the guides and the CLI help still restate the exception in
      words, so a later change of the rule edits each of them again.
  - **B.** Remove the rule from the summaries, and keep one linked home for
    it. Cost: the guides ship without the protocol pages and link none of
    them, and the CLI help shows no link. So a reader of a guide or of the
    help loses the statement of what `--strict` does. Effort: Small.
- **Left out:** Changing strict behaviour is a separate product decision.
  Only two distinct approaches exist: correct each summary, or remove it.
- **Wider fix:** None. The `documentation` skill already requires one home
  for a rule and summaries that agree with it.
- **Previous examples:** On 2026-12-02, the second fix round of the review of
  the branch `calummoore/smaller-json-milestone-7-family-files-jxf1`
  corrected three summaries of this class: `docs/protocol/README.md:19`,
  `docs/protocol/mokly-export.md:202-203`, and
  `docs/protocol/mokly-runtime.md:113-115`.
  Until 2026-12-09, eight pages stated the deployment-file triggers. A docs
  fix then made the section Fetch And Fences of
  `docs/protocol/mokly-shell-fences.md` their home, and five pages now link
  it in place of their own list: `docs/protocol/mokly-viewer.md`,
  `docs/protocol/mokly-export-delivery.md`,
  `docs/protocol/mokly-export-browser.md`,
  `packages/viewer/docs/concepts/README.md` and
  `packages/viewer/docs/deployment/README.md`. Two comparison pages still
  state comparison triggers, `docs/protocol/mokly-comparison-serving.md:149-150`
  and `docs/protocol/mokly-selected-comparisons.md:46-49`.
  [comparison-pages-restate-deployment-trigger.md](./comparison-pages-restate-deployment-trigger.md)
  records that open rest.
  [kept-file-rule-misstated.md](./kept-file-rule-misstated.md) records a
  rule of the fence page that drifted from the code, and it names this item
  as an example of the same class.
- **Related:**
  - [input-failures-discard-warnings.md](./input-failures-discard-warnings.md):
    the same section. Its option D rewrites the Strict Mode section of
    `docs/protocol/mokly-build-warnings.md`, the one home that each summary
    here follows. Its options B and E move the strict decision after
    assembly, still before installation or upload. B also carries every
    warning of an attempt in one list. A summary that links Strict Mode
    follows each change. A summary that restates the rule must then change
    too.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    the same cause. It names this item as one whose protocol line pointers
    drifted, ten of them on `main`. Its recommended option E turns the
    protocol line pointers of this item into section links with the opening
    words of each rule, so an edit above a rule no longer moves them. That
    item waits for the user. This item does not wait for it.
  - `plans/follow-ups/package-page-counts-two-cli-verbs.md`: the same
    paragraph of `docs/protocol/mokly-package.md`, and the same kind of
    problem, a short summary that disagrees with the rule that it sums up.
    That item corrects the count "`serve` and `build` are the two verbs." at
    line 91, the sentence before the summary at line 92. Neither item waits
    for the other.
  - [comparison-pages-restate-deployment-trigger.md](./comparison-pages-restate-deployment-trigger.md):
    the same class. Two comparison pages restate a deployment-file trigger
    that the section Fetch And Fences lacks, as the summaries here restate
    the Strict Mode rule. Neither item waits for the other.
  - `plans/follow-ups/connect-members-guide.md`: a weak link. Its option C
    and its task change the options table of
    `docs/guides/cli/options-and-exit-status.md`, whose rows this item edits.
- **Recommendation:** A. It keeps the useful summaries and makes each one
  true.
- **Action:** fix after merge, apply A, because the user decision of 2026-10-23
  already changed the rule, and each summary only follows it.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L6438).
