# Item pointers into docs, code, and plans drift

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`,
  Milestone 38 review round 2 of `plans/storybook-support.md`: the wider fix
  of finding 559, its options B and D, which the final call split off.
  Updated on 2026-12-08 from the branch
  `calummoore/element-inspection-layers-model-m21-ekdl`, review round 2,
  finding 103: option G, for pointers into code. Updated on 2026-12-08 from
  the branch `calummoore/element-inspection-browse-and-inspect-62jf`, review
  round 2, finding 302: pointers into plans, option H, and its instances.
  Updated on 2026-12-08 from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 1,
  finding 202: the pointers in the live records of a plan, and the merge of
  two sides that each re-aimed their own pointers into one page.
- **Location:** The line pointers into `docs/protocol/` in the items under
  `plans/follow-ups/`, which
  `grep -o -E 'docs/protocol/[a-z0-9/-]+\.md:[0-9]+' plans/follow-ups/*.md`
  lists. The line pointers into code in the same items, which
  `grep -o -E '(packages|crates|apps|xtask|scripts|tests|examples)/[A-Za-z0-9_./@-]+\.(ts|tsx|rs|js|mjs|css):[0-9]+' plans/follow-ups/*.md`
  lists by full path. The line pointers into plans, which
  `grep -o -E 'plans/[a-z0-9-]+\.md:[0-9]+' plans/follow-ups/*.md` lists.
  The line pointers in the live content of each plan under `plans/`, such as
  the **Location** of each decision record of `plans/element-inspection.md`,
  which the same three commands list with `plans/*.md` in place of
  `plans/follow-ups/*.md`.
  `skills/plans/templates/follow-up.md`, the **Location** slot, and
  `skills/plans/references/follow-up-items.md`, the sections "Writing an
  item" and "Keeping an item current", in the `Firna-AI/skills` repository.
  `markdown` at `tests/markdown_links.test.ts:23-31`, which selects the
  checked files, and the inline anchor loop of `anchors` at `:84-85`, which
  reads inline anchors.
- **Reason:** Option D changes the shared skills of every repository that
  uses them, and option B needs the template rule of D, so the user decides.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item, or in the
    live content of a plan, that names a place in a file, such as `docs/protocol/mokly-export.md:160`.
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
  - Items point to code with line pointers too. A commit that adds or removes
    lines above a function moves each pointer below it. On 2026-12-08, the
    second `grep` command of the **Location** found 6,976 such pointers by
    full path, in 930 items. The items that re-anchor moved code pointers name
    the symbol beside each line, as option B of
    `folder-evidence-line-pointers.md` does.
  - A plan holds line pointers too, in the **Location**, **Background**, and
    **Previous examples** of its decision records and in its design calls.
    The `plans` skill makes each of them live content while the plan is
    active, and the branches of later milestones read them. A branch that
    re-aims the pointers of the follow-up items does not always search its
    plan.
  - Two branches can each re-aim their own pointers into one page. When one
    branch merges the other, each side's numbers miss the lines of the merged
    page, also where the text of the pointer does not conflict.
  - Cases of drift:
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
    - On 2026-12-08, the fix commit `6c26bf822` of the branch
      `calummoore/element-inspection-layers-model-m21-ekdl` moved 24 line
      pointers into code, in 13 items, after the docs commit `2c7f10954` of the
      same branch had corrected the line pointers of 26 items. The fix commit
      `2459809fc` then moved 4 more, so a scan found 28 in 16 items.
- **Problem:** Line pointers in follow-up items and in the live content of
  plans go stale when a page or a file gains or loses lines, and no rule or
  check makes a writer find them again. The cases in **Background** pointed
  later readers at other text, in dozens of items at a time.
- **Impact if no action:** A later branch can edit the wrong rule, or miss the
  rule that it must keep. Three items told a later branch to change a rule at
  a wrong line: `vite-tailwind-scan-scopes.md`,
  `vite-sass-outside-root-reads.md`, and `vite-tailwind-source-edit-reload.md`.
- **Root question:** How do follow-up items and the live content of plans
  point to the protocol rules, the code, and the plan passages that they
  depend on, so that each pointer leads to its target now
  and after later edits of the page or the file?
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
    pages only to serve plans, and each anchor costs a line of a page under
    the 250-line cap of protocol Markdown. On 2026-12-08
    `docs/protocol/mokly-export.md` has 217 lines, and
    `xtask/protocol-document-caps.json` gives it no cap of its own. Effort:
    Small.
  - **D.** Propose a rule to the shared skills repository: a follow-up item,
    and the live content of a plan, point to a doc rule by section link and
    the opening words of the rule.
    A change that adds or removes lines of a doc finds each pointer into it
    again by reading the target, and it turns each line pointer that it
    finds into a section link. Cost: the shared instructions of every
    repository change, and the rule lands after the merge. Effort: Small.
  - **E.** Do D, and apply B to the 17 items in the same change. The other
    items, and the protocol pointers in the live content of a plan, move to
    section links when a later change touches the doc that they cite.
    Effort: Small.
  - **F.** Do D, and turn each of the 801 line pointers into protocol pages,
    in 291 items, into a section link in one pass. Cost: each pointer needs
    a read of its rule, which takes more than a day. Effort: Large.
  - **G.** Do D, and extend its rule to code: an item, or the live content of
    a plan, names code by its path
    and its symbol, with no line number, also in **Location**, such as
    `presentWorkspaceInspection` in
    `packages/viewer/src/shell/workspace_inspection_runtime.ts`. A line shift
    then cannot break a pointer, and a search for the symbol finds the
    pointers that a rename breaks. Cost: a symbol can repeat in one file, so a
    pointer can need its enclosing symbol too, such as
    `FrameBoxReader.connect`. It departs from the "file path and line"
    wording of the template, and it replaces the rule of B that keeps line
    numbers for code. Effort: Small.
  - **H.** Propose a report-only script for the shared `plans` skill, beside
    `scripts/follow-ups.sh`. It lists each pointer of an item or of the live
    content of a plan whose cited lines a commit range moved or changed, in
    every form (`path:line`, `:N`, "line
    N", "lines N-M") and with each bullet's path carried across its
    continuation lines. The writer runs it before a commit that changes cited
    files, and after a merge, over the range from the merge base of each
    side, so that it lists the pointers that the merge moved. It fails nothing, so it is no gate and no test, and it also covers
    the line numbers that **Location** keeps under D. Cost: a shared skill
    change and new code. Effort: Medium.
  - **I.** Do E and G in one change: section links for doc rules and symbols
    for code, in follow-up items and in the live content of plans. Effort:
    Small.
- **Left out:**
  - A test that resolves each line pointer: the `testing` skill gives plans
    no test apart from the link check, the repository rules forbid a test
    that asserts the words of a protocol page, and a test cannot tell a
    moved target from a line that still exists.
  - Change nothing: the next status line moves the pointers again.
- **Wider fix:** I. Section links survive the edits that move lines, the
  link test checks them, and the skill rule keeps new items and touched items
  in that form. G gives each code pointer a path and a symbol that a line
  shift cannot break.
- **Previous examples:**
  - The [line pointer drift item](https://github.com/mokly-ai/mokly/blob/be42d49389035be592175cef37933a48ecab0291/plans/follow-ups/follow-up-line-pointer-drift.md),
    which `2e0dec995` deleted on 2026-11-20 after it re-anchored two stale
    pointers. Its option D proposed file-and-symbol anchors for code pointers.
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    57 line pointers into code that moved, in 13 items, at its first check.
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
  - The branch `calummoore/element-inspection-browse-and-inspect-62jf`, on
    2026-12-08. A script re-aimed 127 line pointers of that branch into code,
    READMEs, protocol pages, and the plan. Round 1 of its review still found
    57 stale line pointers in 29 items, in every form: `path:line`, `:N`,
    "line N", and "lines N-M". After a second pass, round 2 of its review
    found more in ten changed items. The script had found a pointer's path
    only on the pointer's own line, so it skipped pointers on continuation
    lines, such as a pointer to `packages/ui/README.md` line 690 on a
    continuation line of `unmarked-lists-lose-list-role.md`, which kept that
    number after the line moved to 720, and a moved block kept an old error of
    its pointer, such as a pointer of `static-stage-frame-deployment-mix.md`
    that named the `ref` line of the frame element in place of its `src`. Two pointers into the
    plan, in `route-copy-differs-from-scrolled-range.md` and
    `text-only-copies-lack-a-target.md`, which commit `2c7f10954` deleted on
    2026-12-08, were one line off. Two older
    pointers were wrong before that branch: `compact-search-activation.md`
    cites the Try again table of `docs/protocol/mokly-viewer.md`
    (`mokly-viewer.md:124-130`) for the compact search, and
    `route-reveal-one-visibility-rule.md` cites
    `packages/viewer/src/shell/changes_activation.ts:103-124`, a file of
    fewer lines. The code and plan pointers are cases for options G and H, and
    the pointer into `mokly-viewer.md` is a case for B, D, and E.
  - On 2026-12-08 round 2 of the review of the branch
    `calummoore/element-inspection-layers-model-m21-ekdl`, pull request #766,
    found 24 line pointers into code in 13 items that a code commit of that
    branch had moved. A later scan found 28 such pointers in 16 items, after
    one more code commit of the branch, and two in the live records of
    `plans/element-inspection.md`. The fix corrected each pointer that the
    code commits of the branch had moved, and named its symbol beside it. It
    is a case for option G.
  - On 2026-12-08 round 1 of the review of the branch
    `calummoore/element-inspection-element-selection-ui-2bh9` found three
    pointers of the decision records of `plans/element-inspection.md` that
    named lines the branch had moved. The branch commit `62ee35652` modified 51
    follow-up items and deleted one, as
    `git diff --name-status e5871be8f 62ee35652 -- plans/follow-ups` shows,
    and it had not searched the plan for pointers.
    - The decision record on what a click on a link does named
      `use_canvas_selection.ts:193-227` as the click handler, which the
      branch had moved into `use_canvas_clicks.ts`.
    - The decision record on a highlight that stops links in Browse named the
      element highlight rule of
      `docs/protocol/mokly-viewer-element-host-features.md` twice. The branch
      had added nine lines above the rule, and the primary branch
      `calummoore/json-data-views-mm0d` re-aimed the same two pointers to its
      own lines 121-122 at commit `798503991`, after the review. After the
      merge, the rule stood at lines 132-133, so the numbers of both sides were
      wrong. After the merge, `plans/` holds 18 pointers into that page, 2 in
      the plan and 16 in 8 follow-up items, as a `grep` for
      `mokly-viewer-element-host-features.md:` followed by a digit counts.
    - The merge re-anchored the pointers by reading each target. The fix
      round named the symbol `useCanvasClicks` beside the code pointer of the
      click handler, a case for options G and H. It put a section link
      beside the two pointers to the element highlight rule, which are
      protocol pointers in a plan, a case for D and E. The merge is a case
      for the merge run of H.
  - On 2026-12-08 round 1 of the review of the branch
    `calummoore/element-inspection-answers-of-2026-12-08-pzhv`, pull request
    #787, found a pointer that the branch's line map skipped. That branch
    added seven lines to the section "Element Pick" of
    `docs/protocol/mokly-viewer-element-host-features.md`, and a script moved
    each pointer whose path stood on the pointer's own line. Line 19 of
    `element-highlight-returns-after-pending-call.md` named the page only in
    prose and cited "(lines 131-132)" for the lifecycle rule, which had moved
    to lines 138-139. The check of that finding also found two pointers of
    decision 21 in `plans/element-inspection.md` that cited `:121-122` for the
    element highlight rule, now at lines 128-129. The fix wrote each pointer
    as `docs/protocol/mokly-viewer-element-host-features.md:138-139` and
    `:128-129`. Option H as written takes a pointer's path only from the
    pointer's own bullet, so it also misses a "lines N-M" pointer whose page
    the bullet names only in prose. It is a case for options D, E, and H.
- **Related:**
  - [item-check-skips-layout-rules.md](./item-check-skips-layout-rules.md): its option C extends `follow-ups.sh`, beside which H here adds a script. Neither answer depends on the other.
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    the same class for line pointers into code. Its option B names the symbol
    beside each pointer and keeps the line, and G here names the symbol in
    place of the line. The options conflict: if Cal chooses G, it replaces the
    form of B there. One change to the skills can cover both.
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
    can carry both. Neither item waits for the other. Its option E answers the same case, finding 103 of 2026-12-08: E keeps the line numbers current, and G here removes them.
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
  - [follow-up-text-errors-2026-12-07.md](./follow-up-text-errors-2026-12-07.md):
    options that interact. Its option B writes the protocol pointers of
    fifteen build items again. If the user answers this item first, that pass
    uses the form of the answer.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md): the same class, line pointers into code that later commits moved. Its option B names the symbol beside each pointer and keeps the line, and G here names the symbol in place of the line. The options conflict: if Cal chooses G, it replaces the form of B there.
  - [plan-hand-offs-go-stale.md](./plan-hand-offs-go-stale.md): the same cause, from the same review: a branch does not search the live text of its own plan, here for line pointers and there for state sentences. Both propose a rule of the `plans` skill, so one skills pull request can carry both. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-03.md](./follow-up-text-errors-2026-12-03.md): options that interact. Its open pass re-anchors line pointers into code that miss their targets. If the user answers this item first, that pass uses the form of the answer.
  - [follow-up-fact-and-link-errors-2026-12-02.md](./follow-up-fact-and-link-errors-2026-12-02.md): options that interact. Its option A re-anchors line pointers into `rest-api.md` and into code. If the user answers this item first, that pass uses the form of the answer.
  - [hover-reader-repeats-box-core.md](./hover-reader-repeats-box-core.md): the same code. Option G here names `FrameBoxReader.connect` as an example of a pointer by symbol. Under the options A and B of that item, `connect` stays in `FrameBoxReader`. Neither item waits for the other.
- **Recommendation:** I. One rule and one small pass give each protocol
  pointer of these items a target that the link test checks and that a
  status line cannot move. G gives each code pointer a path and a symbol that
  a line shift cannot break, at the cost of an enclosing symbol where a name
  repeats. F converts every item at once, but it costs more than a day. H
  finds moved pointers after a change, but it reports and changes no rule, so
  it helps the writer of I and does not replace it.
- **Action:** ask the user, because D changes the shared skills of every
  repository that uses them, B needs the template rule of D, and no recorded
  user decision covers that change.
