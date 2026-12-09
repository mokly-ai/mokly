# Added facts leave item fields out of date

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
  links with no reverse side and for a wait that an added fact records.
- **Answered:** On 2026-12-03, Cal chose A for the earlier
  [item-field question](https://github.com/mokly-ai/mokly/blob/b99d4b84f9e007b97fca0934b2e998dafd6b102a/plans/follow-ups/item-fields-after-added-facts.md).
  The decision keeps the existing item-field and link checks. The question
  about the status lines that link an item stays open. The options B and D
  below, which hold that rule, came back with the later facts of the review
  of pull request #798.
- **Location:** In the `Firna-AI/skills` repository at commit `dcd1662`:
  - `skills/plans/references/follow-up-items.md`: the section "Keeping an
    item current" at lines 160-175, the two-sided rule of "Writing an item"
    at lines 63-65, the fix step of "Checking new items" at line 92, and the
    section "Working on an item" at lines 176-199.
  - `skills/documentation/SKILL.md`, the section "Status lines".
  - `skills/plans/templates/follow-up.md`, `skills/plans/scripts/follow-ups.sh`
    and `skills/decisions-and-findings/references/outcomes.md`, for the
    options that change them.
- **Reason:** No branch waits for these rules, and each option except A changes the shared `plans` skill, the shared `documentation` skill, or both, which every repository that uses the skills follows, so the user decides.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one Markdown file under `plans/follow-ups/` that holds
    every fact of work that waits until after a merge.
  - **Status line:** one line directly below the title of a protocol page.
    It names the behaviour of the page that is not built yet, and it links
    the follow-up item that owns each missing behaviour.
  - **Reverse link:** a **Related** entry in item Y that names item X, when
    item X already names item Y.
- **Background:**
  - The `plans` skill updates an item when a change replaces a decision or
    edits a protocol section ("Keeping an item current"). It asks for a
    search for the same problem only before a new item is added. It asks for
    a suspected source only in a flaky-test record.
  - No rule makes a writer who adds a fact to an existing item, such as an
    occurrence, a measurement, a revert, or an option, re-check the other
    fields of that item, search for the item that owns the same problem, or
    mark a cause that no test, run, or read of the code has shown.
  - Since this item was added, the section "Checking new items" of the same
    reference runs a fresh read-only check before each commit that adds or
    rewrites items. The check reports missing slots, contradicted facts,
    facts that need a lookup, and missing **Related** links. A change that
    adds one fact to an item can count as no rewrite, and the check reads
    neither the items that wait for the changed item nor the status lines
    that link it.
  - On 2026-11-22 the docs change of the branch
    `calummoore/mokly-edit-background-render-olos` added the measured outcome
    of a reverted speed change to six items. Its reviews found these cases of
    the class:
    - `plans/follow-ups/serve-edit-background-pass-split.md` kept a
      Recommendation, an Impact, a Kind, and a Background rule that the new
      facts contradicted, and later recommended two cuts with no effort grade.
    - Three items described the reverted code as live, and named methods that
      the revert removed.
    - `plans/follow-ups/core-rss-retained-free-pages.md` stated an unproven
      cause as a fact, and its probe ran before the event that the cause
      names.
    - The split item and `plans/follow-ups/serve-watch-candidate-plan-cost.md`
      described the same step with no **Related** line between them.
    - Two flaky-test records kept causes that their new occurrences
      contradicted.
    - A new decision item, `plans/follow-ups/mokly-production-expect-rule.md`,
      named `plans/follow-ups/record-release-expect.md`, whose fix waits for
      its answer, but the release item kept an action that applied its fix.
    - `plans/follow-ups/serve-pass-rereads-unchanged-pages.md` and
      `plans/follow-ups/follow-up-effort-grade-mismatch.md` kept facts of
      other items that the change replaced: a ranking that had already
      happened, and a grade that had changed.
  - Earlier cases: on 2026-11-22 the split item missed the cuts of its own
    branch, and
    [experiment-records-related-lines.md](./experiment-records-related-lines.md)
    records missing **Related** lines.
  - The section "Status lines" of the `documentation` skill says what a
    status line links, and that the **Done when** of the linked item names
    the page. It says to remove or narrow the line when the behaviour
    exists. No rule says to write the line from the **Problem** of the
    linked item, or to check the line again when a change edits the cases
    of that item.
  - A widened case of the class: on 2026-12-01 a commit of the branch
    `calummoore/mokly-storybook-integration`, which merged into `main` as
    `e7631becf` (#664) on 2026-12-03, added or extended the status lines of
    14 protocol pages. The next review round and its fix
    round found these lines out of step with their items:
    - The line of `docs/protocol/mokly-storybook-setup.md` left out a
      cleanup that throws partway, which
      `plans/follow-ups/storybook-setup-failure-process-replacement.md`
      records.
    - The line of `docs/protocol/mokly-story-component-uses.md` said that
      "another control character" in a slot name stops the build. The core
      accepts a tab, a line feed, and a form feed. The line also left out
      the subclass failure that
      `plans/follow-ups/story-class-initialization-slots.md` recorded then.
    - The line of `docs/protocol/mokly-storybook.md` left out a gap of the
      render rule of the page, which
      `plans/follow-ups/storybook-setup-before-describe.md` records.
    - The line of `docs/protocol/mokly-storybook-links.md` said that each
      control character breaks a link, but
      `plans/follow-ups/storybook-link-id-url-check.md` records only a tab, a
      line feed, a carriage return, and a control character at the end.
    - The line of `docs/protocol/mokly-vite-adapter-graph-splits.md` named
      each definition that an imported helper creates, but
      `plans/follow-ups/vite-split-clause-declaring-files.md` records the gap
      only when a module that both graphs share declares it.
    - `plans/follow-ups/slot-marker-free-text.md` itself kept "another
      control character" in its title, its test case, and its **Done when**,
      so a test with a tab could close it.
  - A later case, from round 2 of the review of the branch
    `calummoore/comparison-copies-by-reference-nvrk` on 2026-12-02: a change
    of that branch added to `plans/follow-ups/viewer-credential-rule.md` the
    user decision of 2026-11-12, which keeps same-origin credentials for the
    standalone shell. The item kept a Recommendation that omitting every
    credential costs nothing in behaviour, an option that covered only live
    Serve requests, and the Kind, the Reason, and the Action of a question
    that the user had answered. It told the reader to check its options again
    in place of a fix. The same review rewrote every field of the item.
  - A later case of the status lines, from round 2 of the review of the
    branch `calummoore/smaller-json-milestone-9-no-comparison-ib0a` on
    2026-12-04. Its first fix round narrowed option C of
    `plans/follow-ups/unread-comparison-snapshots.md`: C keeps both viewer
    faces in a generation that holds a file, and it keeps the snapshots of
    moved and case-renamed entries and of the scan fallback. No reader opens
    some of these files. The status lines of three protocol pages that link
    the item kept the old claim that its work leaves only the files that a
    reader can open: `docs/protocol/mokly-comparison-serving.md`,
    `docs/protocol/mokly-changes-serving.md` and
    `docs/protocol/mokly-export-delivery.md`. So each line promised what the
    chosen option of its linked item does not deliver. Two sentences of
    `plans/follow-ups/snapshot-resource-copies.md` made the same claim. The
    second fix round rewrote the three lines as "In a build with a comparable
    or removed entry, writing fewer before files that no reader opens waits
    for" the item, which stays true when the cases of the item change, as
    option E here asks.
  - A later case, from round 1 of the review of pull request #768, branch
    `calummoore/smaller-json-milestone-8-records-by-qmnl`, on 2026-12-08. A
    commit of that branch made the viewer decoder throw
    `DetailPositionError` for a cycle of record positions too. It added that
    fact to `plans/follow-ups/detail-position-error-not-exported.md`, but it
    kept the step of option A that asks the decoder to throw the same class
    for a cycle. The fresh check of the items before the next commit
    led to other fixes in that item, but not to a fix of option A. So the item
    asked for work that the code had already done. The fix round of the same
    review deleted the step. Option B here holds this case: a writer who adds
    a fact re-checks every field of the item against it.
  - A later case, from the review of pull request #798, branch
    `calummoore/smaller-json-milestone-13-delete-the-hmpr`, on 2026-12-09:
    - The branch added a **Related** entry to
      `plans/follow-ups/config-keys-hash-written-values.md`. The entry said
      that option D of that item waits for the answer of the new item
      `plans/follow-ups/rust-full-field-pattern-rule.md`, which has
      `decide after merge`. The configuration item kept the kind Fix after
      merge and `fix after merge, apply D`, so a later branch could apply D
      without the user. The fix round set the item to Needs decision and
      `decide after merge`.
    - The branch added 60 **Related** links into 51 other items, and none of
      the 51 had a reverse link. The rule at
      `skills/plans/references/follow-up-items.md:63-65` says: "When two
      linked items stay apart, give each a **Related** line." For example,
      `plans/follow-ups/vite-replaced-settings-act-as-inputs.md` did not name
      the rule item, which lists option F of the Vite item as work that
      waits for its answer. The fix rounds added seven reverse links: the two
      that could change the work of a later branch, and five that the fresh
      item check found. The branch
      `calummoore/smaller-json-final-review-fixes-3eob` added five more of
      the other 53 on 2026-12-09. The reverse-link group of
      `plans/follow-ups/follow-up-text-errors-2026-12-08.md` records the last 48.
    - The branch corrected the term "Document key" of the configuration item.
      `plans/follow-ups/upgrade-steps-name-no-removed-fields.md` still said
      that the term put `documentKey` in the index, until the fix round
      corrected it.
    - The fresh item check found none of these cases. Its fourth question
      asks for items that share a cause, a file, or a fix with the checked
      item and have no **Related** link. Its fix step, at
      `skills/plans/references/follow-up-items.md:92`, fixes each problem
      "in the item", so a report about the other side of a link has no fix.
  - A later case of the status lines, from the review of the branch
    `calummoore/smaller-json-final-review-fixes-3eob` on 2026-12-09:
    - On 2026-12-02 commit `8110387d7` added a strict fact to
      `plans/follow-ups/input-failures-discard-warnings.md`, with its
      condition: a strict attempt stops before assembly when it counts a
      preparation warning. The same commit wrote the **Problem** and the
      **Impact** of that item without the condition. Option B here covers
      that step.
    - On 2026-12-09 commit `ebfadfd49` wrote the status line of
      `docs/protocol/mokly-build-warnings.md` from that **Problem**, as option
      C here asks. The line said that a strict attempt stops before assembly
      and omits the `detail-size` warning. So it called a working strict run a
      gap. The new item `plans/follow-ups/oversized-family-loses-size-warning.md`
      copied the same claim.
    - The same branch then wrote the line at the level of the page rule, as
      option E here asks: one sorted list that reports and counts every
      warning of an attempt waits for the item. That line stays true when the
      cases of the item change.
  - Later cases of links with no reverse side, from the same review on
    2026-12-09:
    - The new item `plans/follow-ups/site-readme-guide-count.md` named
      `plans/follow-ups/xtask-readme-browser-sidecar-count.md` and
      `plans/follow-ups/docs-copy-ci-shard-totals.md` only under **Previous
      examples**. Each of those two items had a **Related** line that named
      the new item. The fresh item check of the branch did not report the
      gap. The same branch then added the two **Related** lines to the new
      item.
    - Commit `9552618c1` added a **Related** line that names the item on
      the order fields that the index carried and no reader used to the item
      on the generated index types that accepted mixed current records, and
      to `plans/follow-ups/test-index-edits-keep-unknown-fields.md`. The order
      fields item named neither. The same branch then added the two reverse
      lines to it. The user answered both items on 2026-12-09, and the
      branch that built the answers deleted them.
    - Until 2026-12-09 the report of option L here was option B of
      [follow-up-text-errors-2026-12-02.md](./follow-up-text-errors-2026-12-02.md).
      That item applies its option A after the merge, and the branch that
      applies A deletes the item. So the report moved here.
- **Problem:** A change that adds facts to an item can leave its other fields,
  its causes, and its links out of date, and no rule asks the writer to check
  them. A status line can also drift from the cases of the item that it
  links, because no rule makes the writer take the line from the item.
- **Impact if no action:** Each review of an item change finds these gaps
  again, and a later branch can start from a field that the item's own facts
  contradict. A reader of a protocol page can miss a gap that an item
  records, or think that a working case fails.
- **Root question:** How does a change that adds facts to a follow-up item
  keep every field, cause, and link of that item true, and each status line
  that links the item?
- **Options:** The options F to K came from the review of pull request #798
  on 2026-12-09. F, G, H, I and K answer the links with no reverse side. J
  answers the wait that an added fact records. I conflicts with the part of
  B that gives both linked items a **Related** line. L moved here from
  `follow-up-text-errors-2026-12-02.md` on 2026-12-09, and it answers the
  links with no reverse side too. I also conflicts with L: under I each link
  lives in one item only, so the report of L would list every link. B is the
  earlier item-field proposal that Cal declined on 2026-12-03, and D holds
  it too.
  - **A.** Change nothing. Each review finds the gaps when it reads the item.
    Cost: the gaps come back in each change, as the review of pull request
    #798 found a wait with no change of outcome and 60 links with no reverse
    side. Effort: Small.
  - **B.** Earlier item-field proposal, declined on 2026-12-03. Add a rule
    to "Keeping an item current": a change that adds a fact
    to an item re-checks every field of the item against it, searches for the
    item that owns the same problem and gives both items a **Related** line,
    re-checks each item that names the changed item or waits for it, and
    calls a cause suspected, with the result that would confirm or reject it,
    until a test, a run, or a read of the code shows it. The fresh check of
    "Checking new items" already finds part of this in a rewrite. B adds the
    change that adds one fact, the items that name or wait for the changed
    item, and the suspected causes. In the case of pull request #798, B makes
    the writer who adds a wait set the outcome of the item again, add the
    reverse entry of each link that it adds, and correct the statements of
    other items about the text that it changes. Cost: it covers the item
    only, not the status lines that link it. It relies on each writer, so a
    link that a writer adds without the re-check still has no reverse side.
    Effort: Small.
  - **C.** Add a rule to the section "Status lines" of the shared
    `documentation` skill: write the line from the **Problem** of each linked
    item, name each case that the item still owns, and check the line again
    in each change that edits the cases of the item. Cost: it covers the
    status lines only, not the other fields of the item. Without the re-check
    of B, it copies a wrong **Problem** into the line, as the case of
    `docs/protocol/mokly-build-warnings.md` in the **Background** shows.
    Effort: Small.
  - **D.** Do B and C in one pull request to the skills repository. This
    would reopen the choice of 2026-12-03. Cost: two shared skills change.
    Effort: Small.
  - **E.** Add a rule to the section "Status lines" of the shared
    `documentation` skill: a status line names each gap at the level of the
    page rule that it breaks, and it leaves the exact cases to the item.
    Cost: a reader must open the item to learn the cases. An edit of the
    cases then leaves the line true. Effort: Small.
  - **F.** Add one question to the prompt of "Checking new items": each
    linked item that does not link back, and each statement in other items
    about the checked item. It detects the case, and the user decides it.
    Cost: it detects and does not prevent. It also needs G, because while
    the fix step says "in the item", a report about another item has no fix.
    Effort: Small.
  - **G.** Change the fix step of "Checking new items", at
    `skills/plans/references/follow-up-items.md:92`. A fix that adds a
    **Related** entry in the checked item also adds the reverse entry in the
    other item, with what the link means, in the same commit. This holds
    also when the other item is outside the diff. Cost: a fix round then
    edits items outside the diff. Effort: Small.
  - **H.** Add one step to "Working on an item", at
    `skills/plans/references/follow-up-items.md:176-199`. Before the work,
    the branch searches the items for the file name of its item, for
    example with `rg -n '{name}' plans/follow-ups`, and reads each entry that
    names it. The search finds each link and each statement about the item:
    a Markdown link, a code-span path, a statement under **Previous
    examples**, and an entry of an inventory item. Cost: the two-sided rule
    stays, so a missing reverse link stays a defect that reviews report. A
    stale fact in the item itself still needs the re-check of B. Effort:
    Small.
  - **I.** Keep each link in one item only, and let
    `skills/plans/scripts/follow-ups.sh` print the items that link to each
    item. A missing reverse link then cannot occur. Effort: Medium.
    - The script must find the file name of each item anywhere in the other
      items, not only Markdown links in **Related** slots. The **Related**
      slot of `vite-replaced-settings-act-as-inputs.md` names items in code
      spans, and `upgrade-steps-name-no-removed-fields.md` names
      `config-keys-hash-written-values.md` under **Previous examples**.
    - I needs the step of H: the branch that takes an item reads the list
      for that item.
    - Cost: it replaces the two-sided rule at
      `skills/plans/references/follow-up-items.md:63-65`, and it changes the
      script and its test. It does not correct a stale fact in another item,
      which B still needs.
  - **J.** Add a **Waits for** slot to the first lines of
    `skills/plans/templates/follow-up.md`. Effort: Medium.
    - The slot names each item whose answer the work needs.
      `scripts/follow-ups.sh` prints each named item that still exists beside
      the kind.
    - "Working on an item" then says that a branch gets each such answer
      first. The outcome rules of
      `skills/decisions-and-findings/references/outcomes.md` let the slot
      carry the wait, so the item keeps the **Kind** and the **Action** of its
      own question.
    - An added wait then changes no outcome field. The wait ends when the
      branch that answers the named item deletes its file.
    - The parent items move the decision items that their **Reason** names
      today into the slot.
    - Cost: it changes the template, the script and its test, a reference of
      the `plans` skill and the outcome rules. A wait that a writer puts only
      in **Related** still escapes the listing.
  - **K.** Add a script to the shared `plans` skill that writes the reverse
    **Related** entry of each link between two items, with the meaning
    copied from the source entry. Add a drift check to the repository gate
    that fails when an item lacks an entry that the script writes. The
    reverse side then cannot go missing, and each item still shows its
    links. Cost: a new gate, which needs the user. Generated lines in
    hand-written items conflict when parallel branches link the same item.
    The script needs a parser for each link shape, such as the code spans in
    the **Related** slot of the Vite item, and its first run edits each item
    with a one-sided link. Effort: Large.
  - **L.** Add a report to `skills/plans/scripts/follow-ups.sh`, with its test
    `tests/follow_ups_test.sh`, that lists each one-way **Related** link of
    the plans directory. Effort: Medium.
    - A one-way link is an item X whose **Related** slot names item Y, when
      the **Related** slot of Y does not name X.
    - The report reads every item each time it runs, so it finds a one-way
      link whatever step or reason leaves it. It would have listed the 60
      one-way links of pull request #798 and the four later one-way links of
      2026-12-09 that the **Background** gives.
    - Unlike K, it writes no line and adds no gate. The writer adds each
      reverse line by hand, with what the link means.
    - Cost: a report that lists defects is a new check, which needs the
      user. It detects and does not prevent. The script needs a parser for
      each link shape, as K does.
- **Left out:** A test of item text or of status lines, because the
  `testing` skill says plans never get a test apart from the link check, and
  no test asserts the words of a protocol page. K stays an option, because
  its drift check compares the items with the output of a script, as the
  check of other generated output does.
- **Wider fix:** D. B gives every writer who adds a fact one rule to keep
  the item current, so reviews need not find the same gaps again. After the
  re-check of B, C keeps each status line that links the item true. E needs
  the item for each reader of the page, and F to L each cover only the
  reverse links or the wait. For a link with no reverse
  side, I is the structural fix, because each link then lives in one item
  only. For a wait that an added fact records, J keeps the outcome fields
  true, because the wait no longer lives in them. Without B, which Cal
  declined on 2026-12-03, E keeps the status line accurate when the exact
  cases in its follow-up item change.
- **Previous examples:** On 2026-11-22,
  `plans/follow-ups/serve-edit-background-pass-split.md` missed the cuts of
  its own branch, and
  [experiment-records-related-lines.md](./experiment-records-related-lines.md)
  records missing **Related** lines. On 2026-12-01, the status lines of a
  commit of `calummoore/mokly-storybook-integration` drifted from their items, as the **Background** says.
  The item `plans/follow-ups/viewer-credential-rule.md` kept fields that its
  added decision contradicted on 2026-12-02, as the **Background** says. On
  2026-12-04 three status lines kept a claim that the narrowed option of
  their linked item no longer met, as the **Background** says. On 2026-12-08
  `plans/follow-ups/detail-position-error-not-exported.md` kept a step of an
  option that its added fact showed as built, as the **Background** says.
  Also on 2026-12-08, round 3 of the review of #703 and its item check found
  five of 138 **Done when** slots that removed a whole status line that also
  held the clause of another item: `unread-comparison-snapshots.md`,
  `configured-stylesheet-package-imports.md`,
  `storybook-stories-function-not-read.md`,
  `render-store-resume-state-record.md`, and
  `render-store-idle-work-owners.md`. In most of them, the clause of the
  other item joined the line after the item was written. On 2026-12-09 a
  status line of `docs/protocol/mokly-build-warnings.md` copied a **Problem**
  of `plans/follow-ups/input-failures-discard-warnings.md` that had dropped
  the condition of its strict fact, as the **Background** says. Also on
  2026-12-09, pull request #798 added 60 **Related** links that went one
  way, and four later links went one way, two into each of two items, as the
  **Background** says.
- **Related:**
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
    the same page, `skills/plans/references/follow-up-items.md`. One pull
    request can change that page for both items.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md): another change to "Keeping an item current" in the shared `plans` skill.
  - [detail-position-error-not-exported.md](./detail-position-error-not-exported.md):
    a later case of the class. A commit added a built fact to it and kept the
    option step that the fact made built.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md): the same page. Its option C adds a rule to "Keeping an item current" that re-anchors the code pointers that a change moves. One pull request to the skills repository can carry both.
  - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md):
    the same page. It changes the prompt of "Checking new items" in
    `skills/plans/references/follow-up-items.md`. One pull request to the
    skills repository can change that page for both items. Neither item waits
    for the other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same class. Its option B adds the rule that a **Done when** names each part of a status line by its link, which the status line rule here also needs. One pull request to the skills repository can carry both.
  - [follow-up-text-errors-2026-12-02.md](./follow-up-text-errors-2026-12-02.md):
    the same class. It records items with no **Done when** slot for the status
    lines that link them, and one-way **Related** links. Options B and C here
    keep the links and the status lines of an item true. Until 2026-12-09 its
    option B also held the report of one-way links that is option L here.
    Neither item waits for the other.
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
    a weak link, the same page `skills/plans/references/follow-up-items.md`
    and the same script. Its option B adds five points to "Checking new
    items", where F and G here change the prompt and the fix step. Its
    option D adds two warnings to `scripts/follow-ups.sh`, which I, J and L
    here change, and its option C changes the template that J here changes. One
    pull request to the skills repository can carry both. Neither item waits
    for the other.
  - [follow-up-list-approval-state.md](./follow-up-list-approval-state.md) and [follow-up-list-hides-item-choices.md](./follow-up-list-hides-item-choices.md): a weak link, the same script. Option B of each prints the outcome of each **Action** beside the kind in `scripts/follow-ups.sh`, and J here prints each item that an item waits for beside the kind. L here adds a report of one-way links to the same script. One pull request to the skills repository can carry them. Neither item waits for the other.
  - [closed-experiment-record-kind.md](./closed-experiment-record-kind.md): a weak link, the same template and script. Its option A adds a kind to `templates/follow-up.md` and `scripts/follow-ups.sh`, and J here adds a **Waits for** slot to both. One pull request to the skills repository can carry both. Neither item waits for the other.
  - [items-quote-moved-crate-versions.md](./items-quote-moved-crate-versions.md): the same page, "Keeping an item current". Its option D adds a rule for lock updates there, and B here adds a rule for added facts. One pull request to the skills repository can carry both. Neither item waits for the other.
  - A weak link, the same script `scripts/follow-ups.sh`, which I, J and L here change: option C of [follow-up-recommendations-without-reason.md](./follow-up-recommendations-without-reason.md), option B of [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md) and option C of [follow-up-effort-grade-mismatch.md](./follow-up-effort-grade-mismatch.md). One pull request to the skills repository can carry them. Neither item waits for the other.
  - [merge-trusts-stored-item-outcomes.md](./merge-trusts-stored-item-outcomes.md): a weak link, the same shared rules. Its option B changes the **Action** placeholder of `skills/plans/templates/follow-up.md`, the outcome rules of `skills/decisions-and-findings/references/outcomes.md` and the parent-item rule of "Work with more than one open question". J here changes the same template, the same outcome rules and the same parent-item rule, so that a waiting item keeps its own **Kind** and **Action**. One pull request to the skills repository can carry both. Neither item waits for the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md): a weak link, the same page `skills/plans/references/follow-up-items.md`. Its option B adds a rule for code pointers to "Writing an item", and B here adds a rule for added facts to "Keeping an item current". One pull request to the skills repository can carry both. Neither item waits for the other.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md): a case of the class. The **Background** here gives it as the item that copied the overstated **Problem** of `input-failures-discard-warnings.md` on 2026-12-09. Neither item waits for the other.
  - [moved-findings-leave-pages-without-status-lines.md](./moved-findings-leave-pages-without-status-lines.md):
    the same class, a status line that does not show the state of the work,
    and the same page, `skills/plans/references/follow-up-items.md`. That item
    adds a rule for a moved finding to that page and to the
    `implementation-review` skill, and options C and E here add a rule to the
    section "Status lines" of the `documentation` skill. One pull request to
    the skills repository can carry both.
  - [item-check-skips-layout-rules.md](./item-check-skips-layout-rules.md): a weak link. It asks which step of the shared skills catches an item that breaks a rule of the item layout, and this item asks how an item keeps a rule of its fields. Neither answer depends on the other.
- **Recommendation:** D. One change to the skills keeps the fields of an item and the status lines that link it true, because the re-check of B corrects a **Problem** before the rule of C copies it into a line. D reopens Cal's choice of A of 2026-12-03 for the item-field part, which the **Answered** slot records, on the later facts of the review of pull request #798: a wait with no change of outcome and 60 links with no reverse side. If Cal keeps that choice, E is the recommendation for the status lines, because it gives readers the gap in the rule and keeps exact cases in the follow-up item. I best protects the codebase against links with no reverse side, but it drops the two-sided rule that B uses.
- **Action:** decide after merge, because D changes the shared skills of
  every repository that uses them, content that the user merged, and it
  reopens the user's choice of 2026-12-03.
