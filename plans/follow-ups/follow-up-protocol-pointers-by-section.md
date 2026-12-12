# Item pointers into docs, code, and plans drift

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`,
  Milestone 38 review round 2 of `plans/storybook-support.md`: the wider fix
  of finding 559, its options B and D, which the final call split off.
  Widened on 2026-12-05 from the branch
  `calummoore/mokly-connect-181-c-settlements-pqsm` with review item 219 of
  the agent-runner embedding review, pull request 21 of
  `Firna-AI/agent-runner`, 2026-12-04.
  Updated on 2026-12-08 from the branch
  `calummoore/element-inspection-layers-model-m21-ekdl`, review round 2,
  finding 103: option G, for pointers into code. Updated on 2026-12-08 from
  the branch `calummoore/element-inspection-browse-and-inspect-62jf`, review
  round 2, finding 302: pointers into plans, option H, and its instances.
  Updated on 2026-12-08 from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 1,
  finding 202: the pointers in the live records of a plan, and the merge of
  two sides that each re-aimed their own pointers into one page. Updated on
  2026-12-09 from the branch `calummoore/json-data-views-mm0d`, review round
  6, finding 1204: the case of a fix round in **Previous examples**. Widened on 2026-12-12 from review finding 4462 of the branch `calummoore/agents-panel-m17-switches-pull-request-7sma`.
- **Location:** The line pointers into docs in the items under
  `plans/follow-ups/`, which
  `grep -oE 'docs/[A-Za-z0-9_./-]+\.md:[0-9]+' plans/follow-ups/*.md` lists,
  and the pointers into protocol pages among them, which
  `grep -o -E 'docs/protocol/[a-z0-9/-]+\.md:[0-9]+' plans/follow-ups/*.md`
  lists. The line pointers into code in the same items, which
  `grep -o -E '(packages|crates|apps|xtask|scripts|tests|examples)/[A-Za-z0-9_./@-]+\.(ts|tsx|rs|js|mjs|css):[0-9]+' plans/follow-ups/*.md`
  lists by full path. The line pointers into plans, which
  `grep -o -E 'plans/[a-z0-9-]+\.md:[0-9]+' plans/follow-ups/*.md` lists.
  The line pointers in the live content of each plan under `plans/`, such as
  the **Location** of each decision record of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md),
  which the same commands list with `plans/*.md` in place of
  `plans/follow-ups/*.md`.
  In the `Firna-AI/skills` repository: the **Location** slot of
  `skills/plans/templates/follow-up.md`, the sections "Writing an item" and
  "Keeping an item current" of `skills/plans/references/follow-up-items.md`,
  the **Location** slot in the section "Item layout" of
  `skills/decisions-and-findings/SKILL.md`, the section "Finding format" of
  `skills/implementation-review/SKILL.md`, and the section "Scope" of
  `skills/implementation-review/references/review-prompt.md`.
  `markdown` at `tests/markdown_links.test.ts:23-31`, which selects the
  checked files, and the inline anchor loop of `anchors` at `:84-85`, which
  reads inline anchors.
- **Reason:** Option D changes the shared skills of every repository that
  uses them, and option B needs the template rule of D, so the user decides.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item, or in the
    live content of a plan, that names a place in a file, such as `docs/protocol/mokly-export.md:170`.
  - **Section link:** a Markdown link to a heading anchor of a page, such as
    `[Assembly And Installation](../../docs/protocol/mokly-export.md#assembly-and-installation)`.
  - **Status line:** one line directly below the title of a protocol page that
    names the behaviour of the page that is not built yet.
- **Background:**
  - Follow-up items point to the doc rules that their work depends on, mostly
    with line pointers. The **Location** slot of the template asks for "Each
    file path and line". The **Location** slot of the item layout in
    `skills/decisions-and-findings/SKILL.md` asks for "The file path and
    line".
  - A review finding asks for "The file path and line reference when
    possible", in the section "Finding format" of
    `skills/implementation-review/SKILL.md`. The reviewer prompt asks the same
    in its section "Scope". Findings become follow-up items.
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
  - No test may assert the words of a protocol page, under the `testing`
    skill.
  - On 2026-12-01, the protocol `grep` command of the **Location** found 801
    line pointers into protocol pages, in 291 items. On 2026-12-05 the same
    command found 1,206, in 391 items. On 2026-12-08, on the smaller
    catalogue JSON branch, it found 1,488, in 448 items.
  - On 2026-12-05, the docs `grep` command of the **Location** found 1,368
    line pointers into Markdown files under a `docs/` folder, 3 of them
    outside the top `docs/` folder. `grep -lE` with the same pattern listed
    418 of the 1,095 items. `grep -oE '(README|AGENTS)\.md:[0-9]+' plans/follow-ups/*.md`
    found 157, in 87 items. 9 of them are also among the 1,368, so the
    README and `AGENTS.md` files add 148. The patterns miss a line number
    without its path, such as `:228-229` after a first pointer, so the
    counts are lower bounds.
  - `Firna-AI/agent-runner` uses the same skills. After its pull request 21
    of 2026-12-04, at least 47 doc line pointers stayed in 18 of its items,
    and its item `plans/follow-ups/follow-ups-cite-docs-by-line.md` converts
    them there.
  - On 2026-12-05 Cal, the maintainer of Mokly, answered in
    `follow-up-copies-of-changed-protocol-sections.md`, in his words "should
    always just use the latest rules on main". So an item links to the
    protocol section on `main` in place of a copy of its rule. The answer
    does not cover a line pointer that cites a rule without a copy of it.
    It also does not cover the "file path and line" wording of the
    **Location** slot, or the rule of D that a change turns each line
    pointer that it finds into a section link. These parts of D stay open.
  - Items point to code with line pointers too. A commit that adds or removes
    lines above a function moves each pointer below it. On 2026-12-08, the
    code `grep` command of the **Location** found 6,976 such pointers by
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
    - Other items still point at wrong lines of that page. At the head of the
      branch `calummoore/smaller-json-final-review-fixes-3eob` on 2026-12-09,
      `vite-replay-computed-imports.md:63` cites line 161 for a
      rule at lines 136 to 138 ("The diagnostic of a transform or resolution
      failure names the logical module ..."), `vite-setup-error-location.md:32`
      cites line 161 for a rule at lines 138 to 140 ("A failure to load the
      setup names the Vite config file ..."), and
      `worker-native-load-versions.md:34` cites line 156 for a rule at lines
      131 to 133 ("Node then loads it and its own imports at evaluation").
    - On 2026-12-08, the fix commit `6c26bf822` of the branch
      `calummoore/element-inspection-layers-model-m21-ekdl` moved 24 line
      pointers into code, in 13 items, after the docs commit `2c7f10954` of the
      same branch had corrected the line pointers of 26 items. The fix commit
      `2459809fc` then moved 4 more, so a scan found 28 in 16 items.
- **Problem:** Line pointers in follow-up items and in the live content of
  plans go stale when a page or a file gains or loses lines, and no rule or
  check makes a writer find them again. The cases in **Background** pointed
  later readers at other text, in dozens of items at a time. New items keep
  adding line pointers, because the skills ask for a line. The pointers into
  protocol pages grew from 801 to 1,206 in four days.
- **Impact if no action:** A later branch can edit the wrong rule, or miss the
  rule that it must keep. Three items told a later branch to change a rule at
  a wrong line: `vite-tailwind-scan-scopes.md`,
  `vite-sass-outside-root-reads.md`, and `vite-tailwind-source-edit-reload.md`.
  Each doc edit needs a manual search for the pointers that it moves.
- **Root question:** How do follow-up items and the live content of plans
  point to the doc rules, the code, and the plan passages that they depend
  on, so that each pointer leads to its target now and after later edits of
  the doc or the file?
- **Options:** The letters follow the options of the review finding that
  found this class.
  - **A.** Re-anchor each wrong pointer by reading the page. The branch
    applied A on 2026-12-01, with a section link beside each corrected line
    in prose, in the 17 items that the **Previous examples** name. The
    change of the primary branch `calummoore/json-optimisation-plan-4bg8`
    that moved the per-entry fields to entry detail 5 deleted one of them, `index-room-under-file-ceiling.md`, on the same day,
    so 16 remain on that branch. `main` still holds that item. A also
    re-anchors the three doc pointers below. The branch
    `calummoore/mokly-connect-181-c-settlements-pqsm` found the first two
    on 2026-12-05, and the branch
    `calummoore/mokly-connect-217-d-connect-smoke-checks-im9h` found the
    third on 2026-12-08. The branch
    `calummoore/mokly-connect-526-c-serve-lifeline-pipe-3fz8` re-anchored a
    fourth on 2026-12-08: `configured-sidecar-storybook-term-unused.md` then
    cited `crates/mokly-cli/README.md:705` for the sentences on the term of
    `configured_sidecar`. #790, commit `3a7df65c5`, changed that pointer to
    `:739` to line 744, and #786, commit `4eb670d7f`, changed it to `:744`
    to line 749. On 2026-12-09, after the merge of #786 into the branch
    `calummoore/build-esbuild-memory-after-config-parts-nfgj`, the sentences
    start at line 749, with
    "`configured_sidecar` in the source phase tells whether one configuration
    needs a sidecar". At the head of the branch
    `calummoore/smaller-json-final-review-fixes-3eob` on 2026-12-09, that
    sentence starts at line 752. This sentence gives the pointer as history,
    so `follow-up-line-references-drift.md` leaves it out of its **Location**.
    Cost: the next edit above a rule can move the line again. Effort: Small.
    - `disabled-github-copy-includes-cleanup-settings.md` cites lines 412-413
      of `docs/ops/environment.md` for the paragraph "GitHub App
      configuration is all-or-none" of its section "Delta Upload Settings".
    - `maintenance-copy-under-delta-upload-heading.md` cites lines 402-444 of
      the same page for the maintenance, GitHub, billing, outbound-link and
      proxy paragraphs of the same section, from "Retention intervals
      accept" to the end of the section.
    - `browser-integrity-check-unmanaged.md` cites lines 243-245 of
      `docs/ops/deploy.md` on its lines 6 and 17, in **Location** and in
      **Background**, for the rule that the Browser Integrity Check is off or
      the API and catalogue hosts are exempt. On 2026-12-08 that rule was at
      lines 246-248, in the section "Prerequisites".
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
    pages only to serve plans, and each anchor costs a line of a page under
    the 250-line cap of protocol Markdown. On 2026-12-08
    `docs/protocol/mokly-export.md` has 217 lines, and
    `xtask/protocol-document-caps.json` gives it no cap of its own. On
    2026-12-09 `docs/protocol/cloud/catalogue-hosting.md`, a page that items
    cite, is at that cap. Effort: Small.
  - **D.** Propose a rule to the shared skills repository: a follow-up item,
    and the live content of a plan, point to a doc rule by section link and
    the opening words of the rule.
    A change that adds or removes lines of a doc finds each pointer into it
    again by reading the target, and it turns each line pointer that it
    finds into a section link. The rule changes the four places of the
    **Location** that ask for a line: the template, the item layout of
    `decisions-and-findings`, and the finding format and the reviewer prompt
    of `implementation-review`. Code keeps its path and line. Cost: the
    shared instructions of every repository change, and the rule lands after
    the merge. Effort: Small.
  - **E.** Do D, and apply B to the 16 items in the same change. The other
    items, and the protocol pointers in the live content of a plan, move to
    section links when a later change touches the doc that they cite. Cost:
    the shared instructions of every repository change, as in D. The line
    pointers of the other items can drift until a change touches their doc.
    Effort: Small.
  - **F.** Do D, and turn each line pointer into protocol pages into a
    section link in one pass. The protocol `grep` command of the
    **Location** found 1,206 such pointers, in 391 items, on 2026-12-05, and
    1,488, in 448 items, on 2026-12-08. Cost: each pointer needs a read of
    its rule, which takes more than a day. About 200 of these pointers
    already carry a section link and the opening words since commit
    `6b314c153`, so for them F only deletes the line number. That commit
    reached `main` only in the squash commit `d18f307dc` of #789 on
    2026-12-08, so a clone does not hold it. Effort: Large.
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
  - **J.** Do I, and extend its rule to pointers into other follow-up items. Such a pointer names the slot and the option, or quotes the opening words, beside the line or in its place. Cost: it changes the shared item template, so the user decides. Added on 2026-12-11 from the review of the branch `calummoore/agents-fh6g`, where one change moved pointers in five items: `follow-up-text-errors-2026-12-03.md`, `follow-up-text-errors-2026-12-08.md`, `follow-up-text-errors-2026-12-09-index-types.md`, `skills-repository-name.md`, and `follow-up-line-references-drift.md`. [follow-up-text-errors-2026-12-11.md](./follow-up-text-errors-2026-12-11.md) records two more such pointers. Effort: Small.
  - **K.** Add a rule to the shared `plans` skill: an item cites a completed record of a plan, such as a ticked TODO, a result line or a decided record, by a GitHub permalink at a fixed commit, never by a line of the live plan. The permalink uses a commit that `main` holds and in which the record already has its final words, for example the merge commit of the pull request that wrote the record. A commit cannot hold its own hash, and `main` squash-merges, so a branch commit can be missing from a clone. The permalink puts `?plain=1` before `#L{number}`. It keeps its line when later edits move the record, and when the last pull request of the plan deletes the plan. The link test skips a URL with a scheme, so the rule adds no check risk. Cost: it changes the shared skills. It covers only completed records. A pointer into a live plan passage stays a case for H, as the **Previous examples** say of plan pointers, because the passage can still change, and I gives section links and symbols only to doc rules and code. Added on 2026-12-12 from review finding 4462 of the branch `calummoore/agents-panel-m17-switches-pull-request-7sma`. There, the two **Previous examples** pointers of `plan-template-joins-checks-and-gate.md` into completed records of `plans/agents-panel.md` pointed to other TODOs after later edits moved the records. That branch replaced both with permalinks at `2bf948983`, a commit of `main`, in the form that `connect-secrets-readable-in-proc.md` already uses. Effort: Small.
- **Left out:**
  - A test that resolves each line pointer: the `testing` skill gives plans
    no test apart from the link check, the `testing` skill forbids a test
    that asserts the words of a protocol page, and a test cannot tell a
    moved target from a line that still exists.
  - Change nothing: the next status line moves the pointers again.
  - Convert the existing pointers without the rule of D, as the agent-runner
    item `plans/follow-ups/follow-ups-cite-docs-by-line.md` does there: new
    items keep adding line pointers, so it fails the goal for each later
    item.
  - A link and anchor check for a repository that has none, such as
    agent-runner: it is a new gate there, and this repository already runs
    `tests/markdown_links.test.ts`, which checks the section links of B and
    D.
- **Wider fix:** I. Section links survive the edits that move lines, the
  link test checks them, and the skill rule keeps new items and touched items
  in that form. G gives each code pointer a path and a symbol that a line
  shift cannot break.
- **Previous examples:**
  - The [line pointer drift item](https://github.com/mokly-ai/mokly/blob/be42d49389035be592175cef37933a48ecab0291/plans/follow-ups/follow-up-line-pointer-drift.md),
    which `2e0dec995` deleted on 2026-11-20 after it re-anchored two stale
    pointers. Its option D proposed file-and-symbol anchors for code pointers.
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    57 line pointers into code that moved, in 13 items, at its first check,
    and 50 in 17 items by its count of 2026-12-03. After its widening of
    2026-12-05, it recorded 61 in 21 items, and after its two widenings of
    2026-12-08, 104 in 40 items. On 2026-12-09 it records 101 in 38 items.
  - [confined-inputs-line-references.md](./confined-inputs-line-references.md):
    one item that cites moved PostCSS lines.
  - The line pointers of
    `plans/follow-ups/storybook-setup-failure-process-replacement.md` into
    the setup page, which a status line of the same branch moved.
  - The 17 items that the branch re-anchored on 2026-12-01. The change of
    the primary branch `calummoore/json-optimisation-plan-4bg8` that moved
    the per-entry fields to entry detail 5 deleted `index-room-under-file-ceiling.md` on the same day, and `main`
    still holds it:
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
  - In `Firna-AI/agent-runner`, nine of ten doc pointers in three items
    pointed one line above their rules, because commits `f9104d3` of
    2026-12-01 and `dab30a8` of 2026-12-02 had added a line above them.
    Commit `0c440ee` of its pull request 21 moved eight of the ten further,
    and review finding 216 of that pull request turned all ten into section
    links in commit `61bbf8b`.
  - On 2026-12-05 the branch `calummoore/mokly-connect-181-c-settlements-pqsm`
    added lines to `docs/protocol/npm-release.md`, `docs/ops/environment.md`,
    `crates/mokly-cli/README.md`, `crates/mokly-cli/src/entry.rs`,
    `scripts/release/manifest.mjs`, `scripts/release/package_reports.mjs`
    and `tests/release_native.test.ts`. That moved 27 line pointers with a
    full path, in 15 items. The branch moved 14 of them, in 7 items, with
    their text. One, line 34 of `scripts/release/package_reports.mjs` in
    `folder-evidence-line-pointers.md`, quotes history, and the line number
    beside it moved with the code. The other 12, in 7 items, already pointed
    at other text at `46e5e47e0`, before the branch. They show that pointers
    into code drift as pointers into docs do. The 9 code pointers among
    them widen `folder-evidence-line-pointers.md`, and the 3 doc pointers
    are part of option A here:
    - Line 77 of `crates/mokly-cli/src/entry.rs`, 4 times in
      `default-sidecar-count.md`, 2 times in
      `sidecar-limit-named-core-count.md` and once in
      `follow-up-text-errors-2026-12-03.md`. The line held a closing brace,
      not the `Environment` value. `sidecar-limit-named-core-count.md` also
      gives the same line twice without the path.
    - Line 43 of `crates/mokly-cli/src/entry.rs`, 2 times in
      `rich-width-source-stream.md`. The line read the `CI` variable, not the
      width code.
    - Line 544 of `crates/mokly-cli/README.md`, in
      `configured-sidecar-storybook-term-unused.md`.
    - Lines 412-413 of `docs/ops/environment.md`, in
      `disabled-github-copy-includes-cleanup-settings.md`, and lines 402-444,
      in `maintenance-copy-under-delta-upload-heading.md`.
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
    [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md). The fix corrected each pointer that the
    code commits of the branch had moved, and named its symbol beside it. It
    is a case for option G.
  - On 2026-12-08 round 1 of the review of the branch
    `calummoore/element-inspection-element-selection-ui-2bh9` found three
    pointers of the decision records of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md) that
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
    decision 21 in [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md) that cited `:121-122` for the
    element highlight rule, now at lines 128-129. The fix wrote each pointer
    as `docs/protocol/mokly-viewer-element-host-features.md:149-150` and
    `:139-140`. Option H as written takes a pointer's path only from the
    pointer's own bullet, so it also misses a "lines N-M" pointer whose page
    the bullet names only in prose. It is a case for options D, E, and H.
  - On 2026-12-08 the branch
    `calummoore/mokly-connect-217-d-connect-smoke-checks-im9h` added lines to
    `docs/ops/deploy.md`, `docs/protocol/cloud/infrastructure-promotion.md`
    and `infra/README.md`, and it extended a cited range of
    `docs/protocol/cloud/deployment-smoke-checks.md`. It added the size of
    each edit to the line pointers of twelve items into these pages, and it
    did not read the targets. The items are
    `browser-integrity-check-unmanaged.md`,
    `cloud-comparison-check-after-deploy.md`,
    `current-only-screen-list-unavailable.md`,
    `foundation-approval-reason-rule-differs-from-policy.md`,
    `foundation-old-commit-reruns-not-refused.md`,
    `foundation-reset-test-omits-instance.md`,
    `github-app-live-smoke-not-recorded.md`,
    `github-identity-403-lacks-typed-reason.md`,
    `infra-readme-misnames-recorded-cli.md`, `pr-39-doc-fixes-still-apply.md`,
    `preview-app-secrets-not-rotated.md` and
    `rollout-skips-secret-shape-checks.md`. Its review found seven wrong
    targets, and each of them had already pointed at other text before the
    branch, so the shift kept them wrong:
    - `docs/ops/deploy.md:675-676`, twice in
      `browser-integrity-check-unmanaged.md`, for the Browser Integrity Check
      incident at lines 689-690.
    - `docs/ops/deploy.md:669-674`, in `preview-app-secrets-not-rotated.md`
      and `rollout-skips-secret-shape-checks.md`, for the webhook secret
      length incident at lines 683-688.
    - `docs/ops/deploy.md:687-693`, in
      `github-identity-403-lacks-typed-reason.md`, for the GitHub identity
      incident at lines 702-706.
    - `docs/ops/deploy.md:767-772`, twice in
      `current-only-screen-list-unavailable.md`, for the
      `operation-unavailable` paragraph at lines 773-780.
    - `infra/README.md:284`, four times in
      `infra-readme-misnames-recorded-cli.md`, for the entry of
      `scripts/record-catalogue-capture.py` at line 291.
    - The range `docs/ops/deploy.md:748-752` in
      `pr-39-doc-fixes-still-apply.md`, for the merge base sentence at lines
      752-753.
    - "the link at line 748" in the same item, for the link
      "Mockup comparison base" at line 756.
  - The fix of that review read each target, corrected each wrong line, and
    gave each pointer a section link and the first words of the cited text.
    It also corrected the ranges that started late or ended early in
    `current-only-screen-list-unavailable.md`,
    `foundation-approval-reason-rule-differs-from-policy.md`,
    `foundation-reset-test-omits-instance.md` and
    `github-app-live-smoke-not-recorded.md`, and the pointers of
    `deploy-render-proof-counts-an-older-chart.md`. That item
    came in with a merge of the plan branch, and its pointers into
    `docs/ops/deploy.md` pointed 2 or 5 lines early after the merge.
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
  - Commit `6b314c153` of the same branch, which reached `main` only in the
    squash commit `d18f307dc` of #789, then re-anchored 250 of these doc
    pointers in 91 items: 200 into protocol pages, 27 into guides, and 23
    into READMEs and crate docs. It mapped each pointer to its new lines by
    exact text, and read the rewritten and split rules by hand. Beside 186
    of the re-anchored protocol pointers it added a section link and the
    opening words of the rule, and 14 more already had a section link. It
    kept every line pointer, because this item asks the user about the form.
  - Review finding 2203 of round 2 of the branch
    `calummoore/agents-panel-m9-session-sandbox-gjcn`, 2026-12-09: a fix
    round, a merge and a page split left about 46 stale ranges in 13 items,
    17 of them into code and 2 into the plan. Its check proposed to extend
    the rule of E to code pointers, by file and symbol, with the line
    beside the name, and as the alternative a report script that compares
    each cited range with the head. That branch re-anchored, by such a
    comparison, the 98 ranges in 43 items that its own commits had moved.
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
    a commit of the primary branch on 2026-12-08, which recorded the answers
    of 2026-12-05, shifted them by an offset,
    without a read of their targets. The fix
    re-anchored each pointer by a read of its target. Under E, the rule of D
    turns each of the 45 into a section link with the opening words of its
    rule, which these edits do not move.
  - On 2026-12-09 round 6 of the review of the element inspection branch,
    `calummoore/json-data-views-mm0d`, found in its finding 1204 that the
    fix round of round 5 had moved the lines of 48 pointers in 23 items and
    made 10 line counts in 9 items false. The fix commits of that round
    re-anchored only the pointers that each commit knew of: a commit that
    added status lines moved the pointers with a full path, and skipped the
    short names such as `mokly-frame-adapter.md:127-128` on the same lines.
    The upgrade steps of two fix commits moved 9 guide pointers that no
    commit re-anchored. The fix of that finding ran a scan of each item
    line that the round did not change, mapped each pointer by its exact
    text, and re-anchored all of them in one last commit of the round.
  - The branch `calummoore/agents-panel-after-the-first-merge-oion`, which
    turned the metered overage writes on for `main-preview` on 2026-12-12,
    found the same class in its review finding 4302. Its first commit
    `905fc2656` added the size of its own runbook edit to each pointer into
    `docs/ops/deploy.md` and `docs/ops/billing-smoke.md`, with no read of
    the target. That kept each earlier error: about 15 pointers in 10 items
    and in `plans/agents-panel.md` then led to other text. The shift also
    skipped the short forms, such as `:220-222` and `:256-263`. Its first
    fix round re-anchored the `path:line` and `:N` forms by their target
    text. The re-review (finding 4307) then found the forms "line N" and
    "lines N-M", two plan pointers whose target text the fix round had
    moved to another page, and the pointers that a second runbook edit of
    the same round moved again. Its second fix round re-anchored those
    after the last doc edit of the round. The finding check of 4307 also
    listed 34 pointers in 20 items that were already wrong on `origin/main`
    at `51f6b6d9b`, among them `browser-integrity-check-unmanaged.md:6`,
    `:17` and `:31`, `deploy-render-proof-counts-an-older-chart.md:7-8`,
    `stable-publish-proof-incomplete.md:6`,
    `operator-docs-pass-300-lines.md:23`,
    `connect-link-capacity-does-not-grow.md:9`,
    `e2b-groups-infer-presence-from-values.md:14` and `:35`,
    `hot-cache-may-not-pay-for-memory.md:6` and
    `portal-ending-date-ignores-cancel-at.md:6` and `:30`. Each needs the
    same read of its target text. The re-review of its second pull
    request (finding 4312) found that a one-line rewrap of
    `docs/ops/billing-smoke.md` had moved 24 live pointers in 8 items and in
    3 decision records of `plans/agents-panel.md`. The fix restored the line
    count of that paragraph. Its finding check also found two pointers that
    were already wrong on `origin/main`:
    `agent-shortened-messages-cannot-be-read.md:9` cites
    `plans/agents-panel.md:3738-3742` for "A message line has Conductive's
    message glyph", and `branch-clone-provider-failure-ends-start.md:27` and
    `:48` cite `plans/agents-panel.md:4513-4521` for "A create job resumes
    the provider sandbox at each claim".
- **Related:**
  - [item-check-skips-layout-rules.md](./item-check-skips-layout-rules.md): its option C extends `follow-ups.sh`, beside which H here adds a script. Neither answer depends on the other.
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    the same class for line pointers into code. Its option B names the symbol
    beside each pointer and keeps the line, and G here names the symbol in
    place of the line. The options conflict: if Cal chooses G, it replaces the
    form of B there. That item proposes no change to the skills, because
    `follow-up-code-pointer-symbols.md` asks for the rule for code pointers.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md):
    the same class, mostly line pointers into code that later commits moved.
    Its doc pointers, one into
    `docs/protocol/cloud/product-accounts-and-roles.md`, two into
    `packages/desktop/README.md`, and 22 into READMEs since 2026-12-09, take
    the form of D here. Its fix stays separate. Its comparison of 2026-12-09
    listed the pointer `crates/mokly-cli/README.md:733` of the sentence on
    `configured-sidecar-storybook-term-unused.md` in option A here. Later on
    2026-12-09 that sentence became history with the current line beside it,
    so that item leaves the pointer here. Its options B and D name the symbol
    beside each code pointer and keep the line, and its option E, like G
    here, names the symbol in place of the line. The options conflict: if Cal
    chooses G, it replaces the form of B and D there.
  - [follow-up-text-errors-2026-12-03.md](./follow-up-text-errors-2026-12-03.md):
    the same cause and fix. It corrects stale facts and pointers of eighteen
    items in one pass, and one of its pointers is among the 12 above. Its
    options also interact with this item: its open pass re-anchors line
    pointers into code that miss their targets, and if the user answers this
    item first, that pass uses the form of the answer.
  - [confined-inputs-line-references.md](./confined-inputs-line-references.md):
    an earlier case of the class in one item. Its own fix stays separate.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md):
    another rule for the shared skills from the same review. One pull request
    to the skills repository can carry both.
  - [follow-up-code-lists-go-stale.md](./follow-up-code-lists-go-stale.md):
    another rule for the section "Keeping an item current". One pull request
    can carry both.
  - [follow-up-template-workspace-rule.md](./follow-up-template-workspace-rule.md),
    [follow-up-effort-grade-mismatch.md](./follow-up-effort-grade-mismatch.md),
    [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md)
    and [closed-experiment-record-kind.md](./closed-experiment-record-kind.md):
    other changes to the template `skills/plans/templates/follow-up.md`.
    Option B of the third limits the **Reason** and **Action** slots of the
    template, and option A of the fourth adds a kind to it. One pull request
    to the skills repository can carry all of them.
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
    can carry both. Neither item waits for the other. Its option E answers the same case, finding 103 of 2026-12-08: E keeps the line numbers current, and G here removes them.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    the same goal for copied protocol rules. Its option C replaces each
    copied rule with a section link, the form of D here.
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
  - [replaced-choices-stay-in-live-plan-text.md](./replaced-choices-stay-in-live-plan-text.md): a rule for the same search. Its option A extends "Keeping an item current" to the live content of the plan, and its recommended option C puts the search by subject and old choice in "Removals and renames" of the shared `git-commit` skill instead. One pull request can carry both.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md):
    the same class for code pointers. It asks the user how a change finds the
    code pointers that it moves. Its option C would also list a moved line
    pointer into a protocol page. Neither item waits for the other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same class.
    Its option C points to protocol rules by section, in the form of D here,
    on top of the six upkeep rules of its option B. One pull request to the skills
    repository can carry both. Neither item waits for the other.
  - Weak links, the same pages. Each changes `skills/plans/templates/follow-up.md`
    or `skills/plans/references/follow-up-items.md`, whose **Location** slot
    and sections D here changes. One pull request to the skills repository
    can carry them all. Neither side waits for the other:
    - [follow-up-list-approval-state.md](./follow-up-list-approval-state.md):
      its options C and D change the Kind field of the template and the
      reference.
    - [follow-up-list-hides-item-choices.md](./follow-up-list-hides-item-choices.md):
      its option C adds a rule for open choices to the reference.
    - [item-check-skips-fix-scale-and-order-rules.md](./item-check-skips-fix-scale-and-order-rules.md):
      its option B adds five points to "Checking new items" of the
      reference, and its option C also changes the **Action** placeholder of
      the template.
    - [option-order-conflicts-with-added-letters.md](./option-order-conflicts-with-added-letters.md):
      its options B, D and E change the **Options** placeholder of the
      template.
    - [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md):
      its option B changes the Likelihood row of "The priority score" in the
      reference.
    - [merge-trusts-stored-item-outcomes.md](./merge-trusts-stored-item-outcomes.md):
      its option B changes the template. Its **Location** names the
      **Action** placeholder of the template and the section "Work with more
      than one open question" of the reference.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class, because that item adds line pointers into protocol pages,
    and it adds links to this item in four other items.
  - [follow-up-text-errors-2026-12-07.md](./follow-up-text-errors-2026-12-07.md):
    options that interact. Its option B writes the protocol pointers of
    fifteen build items again. If the user answers this item first, that pass
    uses the form of the answer.
  - [plan-hand-offs-go-stale.md](./plan-hand-offs-go-stale.md): the same cause, from the same review: a branch does not search the live text of its own plan, here for line pointers and there for state sentences. Both propose a rule of the `plans` skill, so one skills pull request can carry both. Neither item waits for the other.
  - [follow-up-fact-and-link-errors-2026-12-02.md](./follow-up-fact-and-link-errors-2026-12-02.md): options that interact. Its option A re-anchors line pointers into `viewer-chrome.md`, `mokly-guides.md`, and code. If the user answers this item first, that pass uses the form of the answer.
  - [hover-reader-repeats-box-core.md](./hover-reader-repeats-box-core.md): the same code. Option G here names `FrameBoxReader.connect` as an example of a pointer by symbol. Under the options A and B of that item, `connect` stays in `FrameBoxReader`. Neither item waits for the other.
  - [re-anchored-items-miss-template-fields.md](./re-anchored-items-miss-template-fields.md):
    the same pass. It records the older gaps of the item layout in eight items
    that the branch of 2026-12-08 re-anchored, and in this item: this list
    names `follow-up-copies-of-changed-protocol-sections.md` twice. It also
    says that option E here has no cost or risk, but option E here states its
    cost. Option A there and option A here can land in one branch.
  - [browser-integrity-check-unmanaged.md](./browser-integrity-check-unmanaged.md):
    the same pointers. Option A here re-anchors its two pointers to
    `docs/ops/deploy.md:243-245`, on its lines 6 and 17.
  - [markdown-check-lacks-pr-39-rules.md](./markdown-check-lacks-pr-39-rules.md):
    the same link test. That test checks the section links that D asks for,
    so the link rules of that item apply to them.
  - [items-quote-moved-crate-versions.md](./items-quote-moved-crate-versions.md):
    the same class for lock facts. Items name crate releases that later lock
    updates moved. Neither item waits for the other.
  - `plans/follow-ups/follow-up-code-pointers-go-stale.md`: the same rule for pointers into code. Option D here sets it for protocol pages, and its option B sets it for code. One pull request to the skills repository can carry both.
  - [severity-scale-unclear-on-workarounds-and-style.md](./severity-scale-unclear-on-workarounds-and-style.md):
    a weak link, the same pages at other sections. Each of its options except
    A changes the section "Scales" of `skills/decisions-and-findings/SKILL.md`
    and the copy of the scale in
    `skills/implementation-review/references/review-prompt.md`. D here changes
    the item layout of the same `SKILL.md` and the section "Scope" of the same
    `review-prompt.md`. One pull request to the skills repository can carry
    both. Neither item waits for the other.
  - [pr-39-doc-fixes-still-apply.md](./pr-39-doc-fixes-still-apply.md): a
    weak link. The **Previous examples** here name it among the items whose
    line pointers into docs drift, with its range of `docs/ops/deploy.md`.
    Neither item waits for the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md):
    the same places in the shared skills, for code pointers. D here keeps
    "path and line" for code, and that item asks the user whether a code
    pointer also carries a symbol. G here, a path and a symbol with no line,
    is the form of option D there. One pull request to the skills
    repository can carry both rules. Neither item waits for the other.
  - [workspace-plan-edits-have-no-owner.md](./workspace-plan-edits-have-no-owner.md):
    a weak link, the same file at another paragraph. Its option C changes the
    paragraph for a branch that targets a primary branch in
    `skills/implementation-review/references/review-prompt.md`, and D here
    changes the section "Scope" of the same file. One pull request to the
    skills repository can carry both. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): the same cause. That item lists moved pointers into protocol pages and other files. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-11.md](./follow-up-text-errors-2026-12-11.md): the shared wider fix. That item corrects two moved line pointers into another follow-up item, and option J here names the slot or quotes the words beside such a pointer, so that the next move cannot break it. Neither item waits for the other.
- **Recommendation:** I. One rule and one small pass give each protocol
  pointer of these items a target that the link test checks and that a
  status line cannot move. G gives each code pointer a path and a symbol that
  a line shift cannot break, at the cost of an enclosing symbol where a name
  repeats. F converts every item at once, but it costs more than a day. H
  finds moved pointers after a change, but it reports and changes no rule, so
  it helps the writer of I and does not replace it.
- **Action:** decide after merge, because the recommended I changes the shared
  skills of every repository, and no recorded user decision covers that change.
