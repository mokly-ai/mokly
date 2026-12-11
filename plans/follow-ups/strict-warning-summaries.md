# Align strict-mode warning summaries

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan: user item 186, with more lines from the second delta review.
- **Location:**
  - The rule: the section Strict Mode of
    `docs/protocol/mokly-build-warnings.md:180`.
  - The CLI help: `crates/mokly-cli/src/grammar.rs:116` and `:142`, and its
    copy at `docs/protocol/mokly-terminal-help.md:86` and `:122`.
  - The README and the guides: `README.md:166` and `:173`,
    `docs/guides/start/build.md:52`, `docs/guides/cli/check.md:16`,
    `docs/guides/cli/build.md:26`, `docs/guides/cli/publish.md:33` and
    `:105-106`, `docs/guides/cli/serve.md:71`,
    `docs/guides/authoring/screens.md:236-237`, and
    `docs/guides/cli/options-and-exit-status.md:35` and `:52-53`.
  - The protocol pages: `docs/protocol/mokly-upload.md:82-83`,
    `docs/protocol/mokly-export.md:37-40`,
    `docs/protocol/mokly-package.md:91-92`, and
    `docs/protocol/cloud/mockup-links-and-flows.md:18-19`.
  - The design check steps in `docs/design/README.md:67-69`.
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
  - On 2026-12-09, at the head of the branch
    `calummoore/smaller-json-final-review-fixes-3eob`, the short summaries
    that say that every warning fails are at:
    - `README.md:166` and `:173`, and `docs/guides/start/build.md:52`.
    - `docs/guides/cli/check.md:16`, `docs/guides/cli/build.md:26`, and
      `docs/guides/cli/publish.md:33` and `:105-106`.
    - `docs/guides/cli/serve.md:71`,
      `docs/guides/authoring/screens.md:236-237`, and
      `docs/guides/cli/options-and-exit-status.md:35` and `:52-53`.
    - `docs/protocol/mokly-upload.md:82-83`, and the
      [Command](../../docs/protocol/mokly-export.md#command) section of
      `docs/protocol/mokly-export.md`, at lines 37-40.
    - `docs/protocol/mokly-package.md:91-92`, and
      `docs/protocol/mokly-terminal-help.md:86` and `:122`.
    - The design library's Verification section. The check steps now live in
      `docs/design/README.md:67-69`.
    - `docs/protocol/cloud/mockup-links-and-flows.md:18-19`: "Every build,
      validation and publish that this repository runs uses `--strict`, so
      both errors and warnings must be fixed in source." A
      `base-dependencies` warning never fails a strict run, as
      `docs/protocol/cloud/preview-capture.md:18` says for the captures of
      this repository.
    - The CLI help in `grammar.rs`. The `publish` help at line 142 says
      "Fail on every build warning before uploading.".
  - On 2026-12-02, the fixes of a review of the branch
    `calummoore/smaller-json-milestone-7-family-files-jxf1` corrected three
    summaries that this list held. `docs/protocol/README.md:19` and the
    Publish section of `docs/protocol/mokly-export.md`, at lines 201-202, now
    say that a strict run stops installation and upload on a counted warning.
    `docs/protocol/mokly-runtime.md:113-115` says that a counted warning
    fails the command before installation. Each links the Strict Mode rule, so
    they no longer drift, and this list drops them.
  - The Output Transaction section of `docs/protocol/mokly-export.md`, at
    lines 132-135, also says "a counted warning" and links the Strict Mode
    rule. So this list drops it too.
  - On 2026-12-02 this list also gained
    `docs/guides/cli/options-and-exit-status.md:35`, whose table says that
    `--strict` requires a warning-free build.
- **Problem:** Short summaries elsewhere still say that every warning
  fails. The **Background** lists them, as they are on 2026-12-09.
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
    - On a protocol page, in the README, and in the design README,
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
- **Previous examples:** On 2026-12-02, the fixes of a review of the branch `calummoore/smaller-json-milestone-7-family-files-jxf1`
  corrected three summaries of this class: `docs/protocol/README.md:19`,
  `docs/protocol/mokly-export.md:201-202`, and
  `docs/protocol/mokly-runtime.md:113-115`.
  Until 2026-12-09, eight pages stated the deployment-file triggers. A docs
  fix then made the section Fetch And Fences of
  `docs/protocol/mokly-shell-fences.md` their home, and five pages now link
  it in place of their own list: `docs/protocol/mokly-viewer.md`,
  `docs/protocol/mokly-export-delivery.md`,
  `docs/protocol/mokly-export-browser.md`,
  `packages/viewer/docs/concepts/README.md` and
  `packages/viewer/docs/deployment/README.md`. Two comparison pages still
  restate the comparison triggers, `docs/protocol/mokly-comparison-serving.md:153-156`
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
  - [storybook-guide-says-argtypes-skip-validation.md](./storybook-guide-says-argtypes-skip-validation.md):
    a weak link, the same page. Its option A relies on the rule of
    `docs/guides/cli/options-and-exit-status.md:52-53` that `--strict` fails
    on warnings. Neither item waits for the other.
  - [serve-warning-guide-timing.md](./serve-warning-guide-timing.md): the
    same paragraph. Its option A rewrites the warning sentences at
    `docs/guides/cli/serve.md:68-70`, directly above the `--strict` sentence
    at line 71 that the **Location** here names. One pass can make both
    edits. Neither item waits for the other.
  - `plans/follow-ups/package-page-counts-two-cli-verbs.md`: the same
    paragraph of `docs/protocol/mokly-package.md`, and the same kind of
    problem, a short summary that disagrees with the rule that it sums up.
    That item corrects the count "`serve` and `build` are the two verbs." at
    line 91, the sentence before the summary at line 92. Neither item waits
    for the other.
  - [comparison-pages-restate-deployment-trigger.md](./comparison-pages-restate-deployment-trigger.md):
    the same class. Two comparison pages restate the comparison triggers
    that the section Fetch And Fences states, as the summaries here restate
    the Strict Mode rule. Neither item waits for the other.
  - `plans/follow-ups/connect-members-guide.md`: a weak link. Its option C
    and its task change the options table of
    `docs/guides/cli/options-and-exit-status.md`, whose rows this item edits.
  - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md): a weak link, the same class. On 2026-12-09 slots of this item on the branch `calummoore/smaller-json-final-review-fixes-3eob` passed the limits of the template, and the same branch cut them by moves only on that day. Option B there puts each limit in the prompt of the item check. Neither item waits for the other.
  - `plans/follow-ups/guides-cannot-link-protocol-rules.md`: the same cause and a shared fix. Option A here restates the exception in words in nine summaries in seven guides, because `docs/protocol/mokly-build-warnings.md` is not one of the seven published Reference pages, so no checked guide link reaches it. That item asks how a guide links the protocol rule that a step names, with a link that a check reads. Its option E publishes `docs/protocol/mokly-build-warnings.md`, which holds the section Strict Mode, its options D and F let these guide lines link that section, and its option G checks a GitHub link at a commit to it. Neither item waits for the other.
- **Recommendation:** A. It keeps the useful summaries and makes each one
  true.
- **Action:** fix after merge, apply A, because the user decision of 2026-10-23
  already changed the rule, and each summary only follows it.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L6438).
