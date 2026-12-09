# Item pointers into protocol pages drift

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`,
  Milestone 38 review round 2 of `plans/storybook-support.md`: the wider fix
  of finding 559, its options B and D, which the final call split off.
- **Location:** The line pointers into `docs/protocol/` in the items under
  `plans/follow-ups/`, which
  `grep -o -E 'docs/protocol/[a-z0-9/-]+\.md:[0-9]+' plans/follow-ups/*.md`
  lists. `skills/plans/templates/follow-up.md`, the **Location** slot, and
  `skills/plans/references/follow-up-items.md`, the sections "Writing an
  item" and "Keeping an item current", in the `Firna-AI/skills` repository.
  `tests/markdown_links.test.ts:22-30` and `:74`, which select the checked
  files and read inline anchors.
- **Reason:** Option D changes the shared skills of every repository that
  uses them, and option B needs the template rule of D, so the user decides.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item that names a
    place in a file, such as `docs/protocol/mokly-export.md:160`.
  - **Section link:** a Markdown link to a heading anchor of a page, such as
    `[Assembly And Installation](../../docs/protocol/mokly-export.md#assembly-and-installation)`.
  - **Status line:** one line directly below the title of a protocol page that
    names the behaviour of the page that is not built yet.
- **Background:**
  - Follow-up items point to the protocol rules that their work depends on,
    mostly with line pointers. The **Location** slot of the template asks for
    "Each file path and line".
  - Each edit above a rule moves the lines of that rule. A branch that adds a
    status line to a page moves every pointer into that page by two lines,
    the status line and its blank line.
  - `tests/markdown_links.test.ts` checks the file and the anchor of each
    local Markdown link in `AGENTS.md`, `docs/`, `plans/`, every `README.md`,
    and the Markdown files under the cloud license paths. It also reads
    inline anchors such as `<a id="name"></a>`. It does not check a line
    pointer in a code span.
  - The stale-reference search of the `git-commit` skill covers removals and
    renames only. No rule of the `plans` skill makes a writer find each
    pointer into a page again when the page gains or loses lines.
  - No test may assert the words of a protocol page, under the repository
    rules of `AGENTS.md`.
  - On 2026-12-01, the `grep` command of the **Location** found 801 line
    pointers into protocol pages, in 291 items. On 2026-12-08 it found 1488
    line pointers in 448 items.
  - On 2026-12-05 Cal, the maintainer of Mokly, answered in
    `follow-up-copies-of-changed-protocol-sections.md`, in his words "should
    always just use the latest rules on main". So an item links to the
    protocol section on `main` in place of a copy of its rule. The answer
    does not cover a line pointer that cites a rule without a copy of it.
    It also does not cover the "file path and line" wording of the
    **Location** slot, or the rule of D that a change turns each line
    pointer that it finds into a section link. These parts of D stay open.
- **Problem:**
  - On 2026-12-01 the commit `f0cc14f0a` of the Storybook branch changed at
    least 48 line pointers into protocol pages, after the status lines of a
    review round moved those pages. 28 of them, in 15 items, then pointed at
    other text, such as a setup rule in place of the plugin report rule. The
    writer had added an offset in place of reading each page. Each of the 4
    pointers that the review located had already pointed at other text
    before that commit.
  - The fix round re-anchored them by reading each page. In the same items it
    found more pointers that had drifted. `docs/protocol/mokly-vite-adapter.md:163`,
    which commit `c35afa6fe` of the same branch wrote on 2026-11-25, pointed
    at other text, and the rule was at lines 157 to 158. Ten pointers of
    `plans/follow-ups/strict-warning-summaries.md` had drifted on `main`.
  - Other items still point at wrong lines of that page:
    `vite-replay-computed-imports.md:58` cites line 161 for a rule at lines
    155 to 156, `vite-setup-error-location.md:32` cites line 161 for a rule
    at lines 156 to 158, and `worker-native-load-versions.md:34` cites line
    156 for a rule at lines 149 to 151.
- **Impact if no action:** A later branch can edit the wrong rule, or miss the
  rule that it must keep. Three items told a later branch to change a rule at
  a wrong line: `vite-tailwind-scan-scopes.md`,
  `vite-sass-outside-root-reads.md`, and `vite-tailwind-source-edit-reload.md`.
- **Root question:** How do follow-up items point to the protocol rules that
  they depend on, so that each pointer leads to its rule now and after later
  edits of the page?
- **Options:** The letters follow the options of the review finding that
  found this class.
  - **A.** Re-anchor each wrong pointer by reading the page. The branch
    applied A on 2026-12-01, with a section link beside each corrected line
    in prose, in the 17 items that the **Previous examples** name. Commit
    `6aae9c8bb` on `main` deleted one of them,
    `index-room-under-file-ceiling.md`, on the same day, so 16 remain. Cost: the
    next edit above a rule can move the line again. Effort: Small.
  - **B.** In the 16 of those items that remain, point to each protocol rule with a section link
    and the opening words of the rule. Use no line number for a protocol
    rule, also in **Location**. Keep line numbers for code. Benefit: the link
    test already checks the file and the anchor, and an edit above the rule
    breaks nothing. Cost: a section can be long, so the opening words give
    the precision, and it departs from the "file path and line" wording of
    the template. Effort: Small.
  - **C.** Add an inline anchor, such as `<a id="plugin-reports"></a>`, to
    each protocol paragraph that an item cites, and link to it. The link
    test already reads such anchors. Cost: a new markup rule in protocol
    pages only to serve plans, and each anchor adds text to a page that the
    repository gate caps at 250 lines. Effort: Small.
  - **D.** Propose a rule to the shared skills repository: a follow-up item
    points to a doc rule by section link and the opening words of the rule.
    A change that adds or removes lines of a doc finds each pointer into it
    again by reading the target, and it turns each line pointer that it
    finds into a section link. Cost: the shared instructions of every
    repository change, and the rule lands after the merge. Effort: Small.
  - **E.** Do D, and apply B to the 16 items in the same change. The other
    items move to section links when a later change touches the doc that
    they cite. Cost: the shared instructions of every repository change, as
    in D. The line pointers of the other items can drift until a change
    touches their doc. Effort: Small.
  - **F.** Do D, and turn each line pointer into protocol pages into a
    section link in one pass. On 2026-12-08 the `grep` command of the
    **Location** found 1488 such pointers, in 448 items. Cost: each pointer needs
    a read of its rule, which takes more than a day. Effort: Large.
- **Left out:**
  - A test that resolves each line pointer: the `testing` skill gives plans
    no test apart from the link check, the repository rules forbid a test
    that asserts the words of a protocol page, and a test cannot tell a
    moved target from a line that still exists.
  - Change nothing: the next status line moves the pointers again.
- **Wider fix:** E. Section links survive the edits that move lines, the link
  test checks them, and the skill rule keeps new items and touched items in
  that form.
- **Previous examples:**
  - The item `plans/follow-ups/follow-up-line-pointer-drift.md`, which
    `2e0dec995` deleted on 2026-11-20 after it re-anchored two stale
    pointers. `git show 2e0dec995^:plans/follow-ups/follow-up-line-pointer-drift.md`
    shows it. Its option D proposed file-and-symbol anchors for code
    pointers.
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    50 line pointers into code that moved, in 17 items, by its count of
    2026-12-03.
  - [confined-inputs-line-references.md](./confined-inputs-line-references.md):
    one item that cites moved PostCSS lines.
  - The line pointers of
    `plans/follow-ups/storybook-setup-failure-process-replacement.md` into
    the setup page, which a status line of the same branch moved.
  - The 17 items that the branch re-anchored on 2026-12-01. Commit
    `6aae9c8bb` on `main` deleted `index-room-under-file-ceiling.md` on the
    same day:
    `vite-tailwind-scan-scopes.md`, `index-room-under-file-ceiling.md`,
    `vite-sass-outside-root-reads.md`, `vite-tailwind-source-edit-reload.md`,
    `base-extraction-committed-links.md`, `base-link-target-batch-reads.md`,
    `vite-outside-env-directory.md`, `vite-plugin-report-hook-order.md`,
    `vite-static-build-input-evidence.md`,
    `static-evidence-callback-boundary.md`, `strict-warning-summaries.md`,
    `react-lazy-first-render-fallback.md`, `shared-longest-alias-rule.md`,
    `vite-storybook-setup-file-reads.md`, `vite-base-env-dir-in-checkout.md`,
    `mokly-parameter-getters-run-early.md`, and `vite-env-fifo-candidate.md`.
  - Two README pointers that round 2 of the review of the branch
    `calummoore/conductive-recover-the-storybook-merge-s-7o3q` found on
    2026-12-03. They point into `crates/mokly-render/README.md`, not into a
    protocol page, but the doc rule of option D reaches them:
    - `stylesheet-key-unread-settings.md` gave line 244 for the stylesheet
      record key paragraph. At `main` `68a6f6904` that paragraph started at
      line 248, and the README edits of the branch moved it 10 lines down.
    - `graph-preparation-compiles-roots-twice.md` gave lines 254-258 for the
      rule on PostCSS and Vite record keys, and the same README edits moved
      that rule 10 lines down.
    - The fix gave each pointer the opening words of its rule.
  - On 2026-12-08 round 3 of the review of #703 found that
    `comparison-generation-name-rule.md` cited lines of
    `docs/protocol/mokly-comparison-serving.md` that the change had moved.
    The rewrite of "Before Side Of A Build" on the same day moved nine more
    pointers of four items into that section. The primary branch
    re-anchored them by hand.
  - On 2026-12-08 round 2 of the review of the branch
    `calummoore/smaller-json-milestones-12-and-4-removed-0l99`, pull request
    #767, found 49 line pointers in 18 items that the branch had moved. The
    branch removed ten status lines of two lines each, grew READMEs and
    tests, moved code, and merged the primary branch. 45 of the 49 pointed
    into protocol pages and READMEs. 20 of them were already wrong after
    commit `f4b1e4ff9` of the primary branch shifted them by an offset,
    without a read of their targets. The fix
    re-anchored each pointer by a read of its target. Under E, the rule of D
    turns each of the 45 into a section link with the opening words of its
    rule, which these edits do not move.
- **Related:**
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    the same class for line pointers into code. Its option B names the symbol
    beside each pointer. One change to the skills can cover both.
  - [confined-inputs-line-references.md](./confined-inputs-line-references.md):
    an earlier case of the class in one item. Its own fix stays separate.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md):
    another rule for the shared skills from the same review. One pull request
    to the skills repository can carry both.
  - [follow-up-code-lists-go-stale.md](./follow-up-code-lists-go-stale.md):
    another rule for the section "Keeping an item current". One pull request
    can carry both.
  - [follow-up-template-workspace-rule.md](./follow-up-template-workspace-rule.md)
    and [follow-up-effort-grade-mismatch.md](./follow-up-effort-grade-mismatch.md):
    other changes to the template `skills/plans/templates/follow-up.md`. One
    pull request to the skills repository can carry all three.
  - [vite-items-stale-facts.md](./vite-items-stale-facts.md) and
    [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md):
    options that interact. They record the older problems of 15 of the 16
    items of B, and of the deleted `index-room-under-file-ceiling.md`: moved code pointers, more wrong protocol pointers, missing
    links, and stale facts. Their option C points to the protocol rules in
    the form of B here. One pass over these items can apply both.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same page. Its option C adds a rule for copied claims to "Writing an
    item" of `skills/plans/references/follow-up-items.md`, and fields to the
    placeholders of `skills/plans/templates/follow-up.md`. The **Location**
    here names that section and the **Location** slot of that template as
    the places of the rule of D. One pull request to the skills repository
    can carry both. Neither item waits for the other.
  - [closure-read-items-stale-facts.md](./closure-read-items-stale-facts.md):
    options that interact. It corrects line pointers into protocol pages in
    `vite-renderer-pruning-css-modules.md`, and its option C gives them
    section links in the form of D here.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    the same class and the same rule. On 2026-12-05 Cal answered there, in his
    words "should always just use the latest rules on main". So an item links
    to the protocol section on `main` and does not copy its rule. That answer
    bears on the open decision here and on the rule of D. Neither item waits
    for the other.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md):
    the same class for code pointers. It asks the user how a change finds the
    code pointers that it moves. Its option C would also list a moved line
    pointer into a protocol page. Neither item waits for the other.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md):
    an earlier case of the class, with two pointers into
    `docs/protocol/cloud/product-accounts-and-roles.md`. Its fix stays
    separate.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same class.
    Its option C points to protocol rules by section, in the form of D here,
    on top of the four upkeep rules of its option B. One pull request to the skills
    repository can carry both. Neither item waits for the other.
  - Weak links, the same pages. Each changes `skills/plans/templates/follow-up.md`
    or `skills/plans/references/follow-up-items.md`, whose **Location** slot
    and sections D here changes. One pull request to the skills repository
    can carry them all. Neither side waits for the other:
    - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md):
      its option B limits the **Reason** and **Action** slots of the template.
    - [follow-up-list-approval-state.md](./follow-up-list-approval-state.md):
      its options C and D change the Kind field of the template and the
      reference.
    - [follow-up-list-hides-item-choices.md](./follow-up-list-hides-item-choices.md):
      its option C adds a rule for open choices to the reference.
    - [closed-experiment-record-kind.md](./closed-experiment-record-kind.md):
      its option A adds a kind to the template.
    - [item-check-skips-fix-scale-and-order-rules.md](./item-check-skips-fix-scale-and-order-rules.md):
      its option B adds three points to "Checking new items" of the
      reference, and its option C also changes the **Options** and **Action**
      placeholders of the template.
    - [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md):
      its option B changes the Likelihood row of "The priority score" in the
      reference.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class, because that item adds line pointers into protocol pages,
    and it adds links to this item in five other items.
- **Recommendation:** E. One rule and one small pass give each protocol
  pointer of these items a target that the link test checks and that a
  status line cannot move. F converts every item at once, but it costs more
  than a day.
- **Action:** ask the user, because D changes the shared skills of every
  repository that uses them, B needs the template rule of D, and no recorded
  user decision covers that change. Cal's answer of 2026-12-05 covers copies
  of protocol rules only, as **Background** says.
