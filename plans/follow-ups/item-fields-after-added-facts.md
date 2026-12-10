# Added facts leave status lines out of date

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-22, from rounds 4 and 5 of the review of the branch
  `calummoore/mokly-edit-background-render-olos`: the wider fix of findings
  11, 12, 14, 15, 16, 17, and 18. Widened on 2026-12-01 from the branch
  `calummoore/mokly-storybook-integration`, Milestone 38 review round 2 of
  `plans/storybook-support.md`: the wider fix D of finding 556, here option
  C, for the status lines that link an item. Widened on 2026-12-08 from
  round 2 of the review of the branch
  `calummoore/smaller-json-milestone-9-no-comparison-ib0a`, pull request
  #703: the wider fix E of finding 210. Widened on 2026-12-09 from the review
  of pull request #798, branch
  `calummoore/smaller-json-milestone-13-delete-the-hmpr`: the options for
  links with no reverse side and for a wait that an added fact records. Split
  on 2026-12-09 by the fresh item check after the merge of `main` at
  `c11dea03e`: the options for links with no reverse side, F, G, H, I, K and
  L, moved to `one-way-related-links-recur.md`, and the option for a wait, J,
  moved to `added-waits-keep-stale-outcomes.md`. Updated on 2026-12-10 from pull request #820: a case for option B.
  Widened on 2026-12-09 from the branch
  `calummoore/agents-panel-m33-mokly-mcp-server-kiaa`, review round 2 of
  Milestone 33: option D of the check of finding 2277, which widens the class
  from follow-up items to each item in the layout of the
  `decisions-and-findings` skill, a plan decision and a review finding
  included.
- **Location:** In the `Firna-AI/skills` repository at commit `dcd1662`:
  - `skills/documentation/SKILL.md`, the section "Status lines".
  - `skills/plans/references/follow-up-items.md`: the section "Keeping an
    item current" at lines 160-175, for option B.
  - `skills/decisions-and-findings/SKILL.md`: the section "Options", for
    option B on a plan decision or a review finding.
- **Reason:** No branch waits for these rules, and each option except A changes the shared `documentation` skill, the shared `plans` skill, the shared `decisions-and-findings` skill, or several of them, which every repository that uses the skills follows, so the user decides.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Item:** a finding or a question in the layout of the
    `decisions-and-findings` skill, with fields such as **Background**,
    **Location**, **Options** and **Recommendation**. A follow-up item, a plan
    decision and a review finding each use that layout.
  - **Follow-up item:** one Markdown file under `plans/follow-ups/` that holds
    every fact of work that waits until after a merge.
  - **Plan decision:** an item in a plan under `plans/` that asks the user to
    choose before the plan's work goes on.
  - **Status line:** one line directly below the title of a protocol page that
    names its unbuilt behaviour and links the item that owns it.
- **Background:**
  - The `plans` skill updates an item when a change replaces a decision or
    edits a protocol section ("Keeping an item current").
  - It asks for a search for the same problem only before a new item is
    added.
  - It asks for a suspected source only in a flaky-test record.
  - No rule makes a writer who adds a fact to an existing item, such as an
    occurrence, a measurement, a revert, or an option, re-check the other
    fields of that item.
  - No rule makes that writer search for the item that owns the same problem,
    or mark a cause that no test, run, or read of the code has shown.
  - The section "Checking new items" of the same reference runs a fresh
    read-only check before each commit that adds or rewrites items.
  - That check reports missing slots, contradicted facts, facts that need a
    lookup, and missing **Related** links.
  - A change that adds one fact to an item can count as no rewrite.
  - The check reads neither the items that wait for the changed item nor the
    status lines that link it.
  - The section "Status lines" of the `documentation` skill says what a
    status line links, and that the **Done when** of the linked item names
    the page.
  - It says to remove or narrow the line when the behaviour exists.
  - No rule says to write the line from the **Problem** of the linked item,
    or to check the line again when a change edits the cases of that item.
  - On 2026-12-03 Cal, the maintainer of Mokly, chose A, change nothing, for
    the earlier question of this item: "How does a change that adds facts to
    a follow-up item keep every field, cause, and link of that item true?".
  - That answer keeps the existing item-field and link checks.
  - The question about the status lines that link an item stayed open.
  - The options B and D below hold the declined item-field rule. They came
    back with the later facts of the review of pull request #798.
  - The widening of 2026-12-09 asks for the item-field rule again, for plan
    decisions and review findings too. That part reopens the choice of
    2026-12-03, so only Cal can take it up.
  - The `plans` skill tells a writer to read "Keeping an item current" for a
    follow-up item, or when a change replaces a decision or edits a protocol
    section. A writer who adds an option to an open plan decision does
    neither, so a rule in that section alone does not reach a plan decision.
    Every writer of options follows the section "Options" of the
    `decisions-and-findings` skill.
- **Problem:** A status line can drift from the cases of the item that it
  links, because no rule makes the writer take the line from the item or
  check it again. A change that adds facts or options to an item, a plan
  decision and a review finding included, can also leave its other fields,
  its causes, its links, and the **Problem** that a line copies out of date.
- **Impact if no action:** A reader of a protocol page can miss a gap that an
  item records, or think that a working case fails. Each review of an item
  change finds these gaps again.
- **Root question:** How does each status line that links a follow-up item
  stay accurate when a change edits the facts or the cases of that item?
- **Options:** B is the earlier item-field proposal that Cal declined on
  2026-12-03, and D holds it too.
  - **A.** Change nothing. Each review finds the gaps when it reads the item.
    Cost: the gaps come back in each change, as the status line cases in
    **Previous examples** show, and a gap in a plan decision can reach the
    user before a review. Effort: Small.
  - **B.** Earlier item-field proposal, declined on 2026-12-03. Add a rule
    to "Keeping an item current": a change that adds a fact
    to an item re-checks every field of the item against it, searches for the
    item that owns the same problem and gives both items a **Related** line,
    re-checks each item that names the changed item or waits for it, and
    calls a cause suspected, with the result that would confirm or reject it,
    until a test, a run, or a read of the code shows it. The fresh check of
    "Checking new items" already finds part of this in a rewrite. B adds the
    change that adds one fact, the items that name or wait for the changed
    item, and the suspected causes. B puts the same rule for each field and
    each option in the section "Options" of the shared
    `decisions-and-findings` skill, which every writer of options follows, so
    it also reaches a plan decision and a review finding. This reopens Cal's
    choice of 2026-12-03.
    Cost: it covers the item only, not the status lines that link it. It
    relies on each writer. Effort: Small.
  - **C.** Add a rule to the section "Status lines" of the shared
    `documentation` skill: write the line from the **Problem** of each linked
    item, name each case that the item still owns, and check the line again
    in each change that edits the cases of the item. Cost: it covers the
    status lines only, not the other fields of the item. Without the re-check
    of B, it copies a wrong **Problem** into the line, as the case of
    `docs/protocol/mokly-build-warnings.md` in **Previous examples** shows.
    Effort: Small.
  - **D.** Do B and C in one pull request to the skills repository. This
    reopens Cal's choice of 2026-12-03. Cost: three shared skills change,
    `plans`, `documentation` and `decisions-and-findings`.
    Effort: Small.
  - **E.** Add a rule to the section "Status lines" of the shared
    `documentation` skill: a status line names each gap at the level of the
    page rule that it breaks, and it leaves the exact cases to the item.
    Cost: a reader must open the item to learn the cases. An edit of the
    cases then leaves the line true. Effort: Small.
- **Left out:**
  - A test of item text or of status lines, because the `testing` skill says
    plans never get a test apart from the link check, and no test asserts the
    words of a protocol page.
  - A separate follow-up item for plan decisions beside this one: D is better
    on every point, because one item then holds the class, and one pull
    request to the skills repository carries its rules.
  - A fresh options check of each plan decision after each added option: the
    second-pass prompt checks the options and the recommendation, not the
    **Location** or the facts of the **Background**, so it fails the goal.
- **Wider fix:** D. B gives every writer who adds a fact one rule to keep
  the item current, and after that re-check C keeps each status line that
  links the item true. E needs the item for each reader of the page.
- **Previous examples:**
  - On 2026-11-22 the docs change of the branch
    `calummoore/mokly-edit-background-render-olos` added the measured outcome
    of a reverted speed change to six items. Its reviews found these cases:
    - `serve-edit-background-pass-split.md` kept a Recommendation, an
      Impact, a Kind, and a Background rule that the new facts contradicted.
    - The same item later recommended two cuts with no effort grade.
    - The same item missed the cuts of its own branch.
    - Three items described the reverted code as live, and named methods that
      the revert removed.
    - `core-rss-retained-free-pages.md` stated an unproven cause as a fact.
    - Its probe ran before the event that the cause names.
    - The split item and `serve-watch-candidate-plan-cost.md` described the
      same step with no **Related** line between them.
    - Two flaky-test records kept causes that their new occurrences
      contradicted.
    - A new decision item, `mokly-production-expect-rule.md`, named
      `record-release-expect.md`, whose fix waits for its answer.
    - The release item kept an action that applied its fix.
    - `serve-pass-rereads-unchanged-pages.md` kept a ranking of another item
      that had already happened.
    - `follow-up-effort-grade-mismatch.md` kept a grade of another item that
      had changed.
  - [experiment-records-related-lines.md](./experiment-records-related-lines.md)
    records missing **Related** lines.
  - On 2026-12-01 a commit of the branch
    `calummoore/mokly-storybook-integration` added or extended the status
    lines of 14 protocol pages.
  - That branch merged into `main` as `e7631becf` (#664) on 2026-12-03.
  - The next review round and its fix round found these lines out of step
    with their items:
    - The line of `docs/protocol/mokly-storybook-setup.md` left out a
      cleanup that throws partway, which
      `storybook-setup-failure-process-replacement.md` records.
    - The line of `docs/protocol/mokly-story-component-uses.md` said that
      "another control character" in a slot name stops the build.
    - The core accepts a tab, a line feed, and a form feed.
    - The same line left out the subclass failure that
      `story-class-initialization-slots.md` recorded then.
    - The line of `docs/protocol/mokly-storybook.md` left out a gap of the
      render rule of the page, which `storybook-setup-before-describe.md`
      records.
    - The line of `docs/protocol/mokly-storybook-links.md` said that each
      control character breaks a link.
    - `storybook-link-id-url-check.md` records only a tab, a line feed, a
      carriage return, and a control character at the end.
    - The line of `docs/protocol/mokly-vite-adapter-graph-splits.md` named
      each definition that an imported helper creates.
    - `vite-split-clause-declaring-files.md` records the gap only when a
      module that both graphs share declares it.
    - `slot-marker-free-text.md` itself kept "another control character" in
      its title, its test case, and its **Done when**, so a test with a tab
      could close it.
  - On 2026-12-02 round 2 of the review of the branch
    `calummoore/comparison-copies-by-reference-nvrk` found a case in
    `viewer-credential-rule.md`, an item deleted on 2026-12-10 after its fix:
    - A change of that branch added to the item the user decision of
      2026-11-12, which keeps same-origin credentials for the standalone
      shell.
    - The item kept a Recommendation that omitting every credential costs
      nothing in behaviour.
    - It kept an option that covered only live Serve requests.
    - It kept the Kind, the Reason, and the Action of a question that the
      user had answered.
    - It told the reader to check its options again in place of a fix.
    - The same review rewrote every field of the item.
  - On 2026-12-04 round 2 of the review of the branch
    `calummoore/smaller-json-milestone-9-no-comparison-ib0a` found a status
    line case:
    - Its first fix round narrowed option C of
      `unread-comparison-snapshots.md`.
    - C keeps both viewer faces in a generation that holds a file, and it
      keeps the snapshots of moved and case-renamed entries and of the scan
      fallback.
    - No reader opens some of these files.
    - The status lines of `docs/protocol/mokly-comparison-serving.md`,
      `docs/protocol/mokly-changes-serving.md` and
      `docs/protocol/mokly-export-delivery.md` link the item.
    - They kept the old claim that its work leaves only the files that a
      reader can open.
    - So each line promised what the chosen option of its linked item does
      not deliver.
    - Two sentences of `snapshot-resource-copies.md` made the same claim.
    - The second fix round rewrote the three lines as "In a build with a
      comparable or removed entry, writing fewer before files that no reader
      opens waits for" the item.
    - That wording stays true when the cases of the item change, as option E
      asks.
  - On 2026-12-08 round 3 of the review of #703 and its item check found
    five of 138 **Done when** slots that removed a whole status line that
    also held the clause of another item: `unread-comparison-snapshots.md`,
    `configured-stylesheet-package-imports.md`,
    `storybook-stories-function-not-read.md`,
    `render-store-resume-state-record.md`, and
    `render-store-idle-work-owners.md`.
  - In most of them, the clause of the other item joined the line after the
    item was written.
  - On 2026-12-08 round 1 of the review of pull request #768, branch
    `calummoore/smaller-json-milestone-8-records-by-qmnl`, found a case in
    `detail-position-error-not-exported.md`:
    - A commit of that branch made the viewer decoder throw
      `DetailPositionError` for a cycle of record positions too.
    - It added that fact to the item, but it kept the step of option A that
      asks the decoder to throw the same class for a cycle.
    - The fresh item check before the next commit led to other fixes in that
      item, but not to a fix of option A.
    - So the item asked for work that the code had already done.
    - The fix round of the same review deleted the step.
    - Option B here holds this case: a writer who adds a fact re-checks every
      field of the item against it.
  - On 2026-12-09 the review of pull request #798 found that the branch had
    corrected the term "Document key" of
    `config-keys-hash-written-values.md`.
  - `upgrade-steps-name-no-removed-fields.md` still said that the term put
    `documentKey` in the index, until the fix round corrected it.
  - On 2026-12-09 the review of the branch
    `calummoore/smaller-json-final-review-fixes-3eob` found a status line
    case:
    - On 2026-12-02 the branch `calummoore/json-optimisation-plan-4bg8`,
      when it recorded the follow-up items of the review of #649, added a
      strict fact to `input-failures-discard-warnings.md`, with its condition: a strict
      attempt stops before assembly when it counts a preparation warning.
    - The same edit wrote the **Problem** and the **Impact** of that item
      without the condition. Option B here covers that step.
    - On 2026-12-09 the branch under review, when it marked every missing
      size warning, wrote the status line of
      `docs/protocol/mokly-build-warnings.md` from that **Problem**, as
      option C here asks.
    - The line said that a strict attempt stops before assembly and omits the
      `detail-size` warning. So it called a working strict run a gap.
    - The new item `oversized-family-loses-size-warning.md` copied the same
      claim.
    - The same branch then wrote the line at the level of the page rule, as
      option E here asks: one sorted list that reports and counts every
      warning of an attempt waits for the item.
    - That line stays true when the cases of the item change.
  - On 2026-12-09 round 2 of the review of the branch
    `calummoore/agents-panel-m33-mokly-mcp-server-kiaa` found a case in a
    plan decision. The open decision of `plans/agents-panel.md` that asks the
    user how the Mokly MCP server reads the build errors of serve has options
    A to J.
    - Commit `b1ba5a8c7` added option J, "F, with an end-of-turn hook", in the
      fix of a review finding. The same commit wrote a **Background** line
      that gives a release cost to "the serve part of A, B, F or G" and says
      that "only F" then answers that serve cannot report build errors. It
      wrote a **Location** row "a row for the new route of A, F and G". It
      took both from an options check that was written before J existed, and
      that also left out I, which makes serve itself the server. The older
      **Location** row "for A, F, G and I" did not get J either.
    - A shared assumption cited "the words "three tools"" of the user's
      answer of 2026-12-04, with no page, and the **Background** said
      "Decision 176 A gives the server three tools." The user's recorded
      answer names three abilities. The words come from the decision line of
      "The Mokly MCP Server" in `docs/protocol/cloud/agent-sessions-sandbox.md`,
      which commit `8906201c2` wrote on 2026-12-04.
    - The **Location** also left out the sections that option I reverses and
      the opening paragraph of `docs/protocol/mokly-mcp.md`, which options C,
      D, E and H change.
    - The next review found these gaps, and its fix round corrected each
      field of the decision against every option.
  - On 2026-12-10 a review of pull request #820, branch
    `calummoore/smaller-json-milestone-14-index-types-hk0o`, found a case in
    `guides-cannot-link-protocol-rules.md`:
    - That item asks how a guide links the protocol rule that a step names.
      Its size bullet names the `detail-size` warning in the index 11 section
      of `docs/guides/start/upgrade.md`. Its record position bullet, in the
      same section, names a position that names no record. Its option D links
      a protocol page that the package ships by its relative path.
    - On 2026-12-10 that branch, when it kept the record position rule only
      on its protocol page, added the record position bullet to
      the **Location**, a previous example and a **Related** entry of that item.
    - The item kept its **Problem**, its options D, F and G and their costs
      for the size bullet only. It did not say that B and E link the size
      bullet only, or that the tag `v0.27.0` has no section "Encoded Records"
      for the link of D to the record position bullet.
    - `upgrade-guide-passes-300-lines.md` also kept two lines that said that
      the item cites only the size bullet: the line of its inventory, and its
      **Related** entry for the item, which left out the link of D, F and G to
      the record position bullet.
    - The fix round of the same review named both bullets in each of those
      places.
    - Option B here holds this case: a writer who adds a fact re-checks every
      field of the item against it. B reopens the user's choice of
      2026-12-03, so the rule still waits for the user.
- **Related:**
  - [one-way-related-links-recur.md](./one-way-related-links-recur.md): the
    same source item, split on 2026-12-09. It holds the options for links
    with no reverse side. Its option E keeps each link in one item only,
    which conflicts with the part of B here that gives both linked items a
    **Related** line. Neither item waits for the other.
  - [added-waits-keep-stale-outcomes.md](./added-waits-keep-stale-outcomes.md):
    the same source item, split on 2026-12-09. It holds the options for a
    wait that an added fact records. Its option B narrows the re-check of B
    here to the wait. Neither item waits for the other.
  - [follow-up-code-lists-go-stale.md](./follow-up-code-lists-go-stale.md):
    another rule for "Keeping an item current", for lists of code places. The
    two can change the skill in one pull request.
  - [experiment-records-related-lines.md](./experiment-records-related-lines.md):
    an earlier case of the missing **Related** lines.
  - [follow-up-template-workspace-rule.md](./follow-up-template-workspace-rule.md):
    another rule for the shared `plans` skill from the same reviews.
  - [plan-template-lacks-status-line-slot.md](./plan-template-lacks-status-line-slot.md):
    another change to the shared `plans` skill: a status-line slot in the
    plan template. One skills pull request can carry both.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    another rule for the shared skills from the same review of 2026-12-01,
    for the line pointers of an item into a protocol page. One pull request
    to the skills repository can carry both.
  - [vite-items-stale-facts.md](./vite-items-stale-facts.md) and
    [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md):
    a later case of the class. They record 26 missing **Related** links, 15 and 11, and
    stale fields in 16 items and more, which option B here prevents.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same page, `skills/plans/references/follow-up-items.md`, and the same
    case of `viewer-credential-rule.md`. One pull request can change that
    page for both items.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md): another change to "Keeping an item current" in the shared `plans` skill.
  - [detail-position-error-not-exported.md](./detail-position-error-not-exported.md):
    a later case of the class. A commit added a built fact to it and kept the
    option step that the fact made built.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md): the same page. Its option C adds a rule to "Keeping an item current" that re-anchors the code pointers that a change moves. One pull request to the skills repository can carry both.
  - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md):
    the same page and the same class. Its problem starts when a writer adds a
    fact to a **Reason** or an **Action**. It changes the prompt of "Checking
    new items" in `skills/plans/references/follow-up-items.md`, the follow-up
    template and `skills/decisions-and-findings/SKILL.md`, as B here changes
    that skill. One pull request to the skills repository can change those
    pages for both items. Neither item waits for the other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same class. Its option B adds the rule that a **Done when** names each part of a status line by its link, which the status line rule here also needs. One pull request to the skills repository can carry both.
  - [follow-up-text-errors-2026-12-02.md](./follow-up-text-errors-2026-12-02.md):
    the same class. It records items with no **Done when** slot for the status
    lines that link them, and one-way **Related** links. Options B and C here
    keep the fields and the status lines of an item true. Its report of
    one-way links moved to `one-way-related-links-recur.md`. Neither item
    waits for the other.
  - [follow-up-text-errors-2026-12-03.md](./follow-up-text-errors-2026-12-03.md)
    and
    [closure-read-items-stale-facts.md](./closure-read-items-stale-facts.md):
    weaker links of the same class. They correct by hand stale facts and
    pointers that later changes left in other items, which option B here
    prevents in part. Neither side waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same cause, and that item edits `viewer-credential-rule.md` and
    `mokly-production-expect-rule.md`, which this item cites.
  - [item-check-skips-fix-scale-and-order-rules.md](./item-check-skips-fix-scale-and-order-rules.md):
    a weak link, the same page `skills/plans/references/follow-up-items.md`.
    Its option B adds five points to "Checking new items", and B here adds a
    rule to "Keeping an item current". One pull request to the skills
    repository can carry both. Neither item waits for the other.
  - [items-quote-moved-crate-versions.md](./items-quote-moved-crate-versions.md): the same page, "Keeping an item current". Its option D adds a rule for lock updates there, and B here adds a rule for added facts. One pull request to the skills repository can carry both. Neither item waits for the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md): a weak link, the same page `skills/plans/references/follow-up-items.md`. Its option B adds a rule for code pointers to "Writing an item", and B here adds a rule for added facts to "Keeping an item current". One pull request to the skills repository can carry both. Neither item waits for the other.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md): a case of the class. **Previous examples** here gives it as the item that copied the overstated **Problem** of `input-failures-discard-warnings.md` on 2026-12-09. Neither item waits for the other.
  - [moved-findings-leave-pages-without-status-lines.md](./moved-findings-leave-pages-without-status-lines.md):
    the same class, a status line that does not show the state of the work,
    and the same page, `skills/plans/references/follow-up-items.md`. That item
    adds a rule for a moved finding to that page and to the
    `implementation-review` skill, and options C and E here add a rule to the
    section "Status lines" of the `documentation` skill. One pull request to
    the skills repository can carry both.
  - [replaced-choices-stay-in-live-plan-text.md](./replaced-choices-stay-in-live-plan-text.md): a rule for the same search. Its option A extends "Keeping an item current" in the shared `plans` skill to the live content of the plan, and its recommended option C puts the search by subject and old choice in "Removals and renames" of the shared `git-commit` skill instead. One pull request to the skills repository can carry both.
  - [partial-milestone-status-lines-unsearched.md](./partial-milestone-status-lines-unsearched.md): another rule for status lines in the shared skills. Its option C changes the section "Status lines" of the `documentation` skill, as C here does, so one pull request can carry both.
  - [options-check-judgments-miss-plan-decisions.md](./options-check-judgments-miss-plan-decisions.md):
    the same plan decision of 2026-12-09. That item covers approaches that an
    options check drops, not fields that an added option leaves stale, so it
    is no home for this class. Both change shared skills, so one pull request
    to the skills repository can carry both.
  - [follow-up-list-hides-item-choices.md](./follow-up-list-hides-item-choices.md),
    [follow-up-list-approval-state.md](./follow-up-list-approval-state.md) and
    [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md):
    weak links, the same page, `skills/plans/references/follow-up-items.md`.
    Each also changes that page, so one pull request can change it for all.
  - [follow-up-code-pointers-go-stale.md](./follow-up-code-pointers-go-stale.md):
    a weak link, the same section "Keeping an item current", for item pointers
    into code that a change moves.
  - [item-check-skips-layout-rules.md](./item-check-skips-layout-rules.md): a weak link. It asks which step of the shared skills catches an item that breaks a rule of the item layout, and this item asks how an item keeps a rule of its fields. Neither answer depends on the other.
- **Recommendation:** E. A line at the level of the page rule stays true when
  the cases of its item change, and E does not reopen Cal's choice of
  2026-12-03. D best protects the codebase, because the re-check of B also
  corrects a **Problem** before C copies it into a line.
- **Action:** decide after merge, because E changes the shared
  `documentation` skill that the user merged and that every repository uses.

The answered question of 2026-12-03: [item-fields-after-added-facts.md at `b99d4b84f`](https://github.com/mokly-ai/mokly/blob/b99d4b84f9e007b97fca0934b2e998dafd6b102a/plans/follow-ups/item-fields-after-added-facts.md).
