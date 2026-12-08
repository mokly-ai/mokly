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
    pointers into protocol pages, in 291 items.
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
  - Other items still point at wrong lines of that page. At commit
    `e948cbe78`, `vite-replay-computed-imports.md:63` cites line 161 for a
    rule at lines 136 to 138 ("The diagnostic of a transform or resolution
    failure names the logical module ..."), `vite-setup-error-location.md:32`
    cites line 161 for a rule at lines 138 to 140 ("A failure to load the
    setup names the Vite config file ..."), and
    `worker-native-load-versions.md:34` cites line 156 for a rule at lines
    131 to 133 ("Node then loads it and its own imports at evaluation").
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
    in prose, in the 17 items that the **Previous examples** name. Cost: the
    next edit above a rule can move the line again. Effort: Small.
  - **B.** In those 17 items, point to each protocol rule with a section link
    and the opening words of the rule. Use no line number for a protocol
    rule, also in **Location**. Keep line numbers for code. Benefit: the link
    test already checks the file and the anchor, and an edit above the rule
    breaks nothing. Cost: a section can be long, so the opening words give
    the precision, and it departs from the "file path and line" wording of
    the template. Effort: Small.
  - **C.** Add an inline anchor, such as `<a id="plugin-reports"></a>`, to
    each protocol paragraph that an item cites, and link to it. The link
    test already reads such anchors. Cost: a new markup rule in protocol
    pages only to serve plans, and `docs/protocol/mokly-export.md` is at its
    cap of 250 lines. Effort: Small.
  - **D.** Propose a rule to the shared skills repository: a follow-up item
    points to a doc rule by section link and the opening words of the rule.
    A change that adds or removes lines of a doc finds each pointer into it
    again by reading the target, and it turns each line pointer that it
    finds into a section link. Cost: the shared instructions of every
    repository change, and the rule lands after the merge. Effort: Small.
  - **E.** Do D, and apply B to the 17 items in the same change. The other
    items move to section links when a later change touches the doc that
    they cite. Effort: Small.
  - **F.** Do D, and turn each of the 801 line pointers into protocol pages,
    in 291 items, into a section link in one pass. Cost: each pointer needs
    a read of its rule, which takes more than a day. About 200 of these
    pointers already carry a section link and the opening words since
    commit `6b314c153`, so for them F only deletes the line number.
    Effort: Large.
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
    52 line pointers into code that moved, in 13 items.
  - [confined-inputs-line-references.md](./confined-inputs-line-references.md):
    one item that cites moved PostCSS lines.
  - The line pointers of
    `plans/follow-ups/storybook-setup-failure-process-replacement.md` into
    the setup page, which a status line of the same branch moved.
  - The 17 items that the branch re-anchored on 2026-12-01:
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
  - On 2026-12-08 round 1 of the review of the branch
    `calummoore/mokly-config-parts-jx9q` compared the text of each cited
    line range at the merge base `b561a50c6` and at the reviewed commit
    `8678c062f`, and counted each range whose text differs. In 77 items that
    the branch did not edit, 192 line pointers into `docs/` led to other
    text: 157 to text at other lines of the same page, and about 35 to text
    that the branch rewrote or moved to a new page. 25 pointers in 8 items
    that the branch edited drifted the same way, and so did 17 pointers in
    13 items into READMEs and crate docs. 4 of these 17 point into crate
    docs named `code.md` and `delivery.md`, not into READMEs. A later rerun
    at the same two commits gave the same 192 and 17, and 27 pointers in 10
    edited items in place of 25 in 8.
  - Commit `6b314c153` of the same branch then re-anchored 250 of these doc
    pointers in 91 items: 200 into protocol pages, 27 into guides, and 23
    into READMEs and crate docs. It mapped each pointer to its new lines by
    exact text, and read the rewritten and split rules by hand. Beside 186
    of the re-anchored protocol pointers it added a section link and the
    opening words of the rule, and 14 more already had a section link. It
    kept every line pointer, because this item asks the user about the form.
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
    options that interact. They record the older problems of 16 of the 17
    items of B: moved code pointers, more wrong protocol pointers, missing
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
- **Recommendation:** E. One rule and one small pass give each protocol
  pointer of these items a target that the link test checks and that a
  status line cannot move. F converts every item at once, but it costs more
  than a day.
- **Action:** ask the user, because D changes the shared skills of every
  repository that uses them, B needs the template rule of D, and no recorded
  user decision covers that change.
