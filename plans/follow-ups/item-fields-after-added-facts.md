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
  #703: the wider fix E of finding 210.
- **Location:** `skills/plans/references/follow-up-items.md`, the section
  "Keeping an item current", and
  `skills/documentation/SKILL.md`, the section "Status lines", in the
  `Firna-AI/skills` repository.
- **Reason:** The fix is a new rule in the shared `plans` skill, the shared
  `documentation` skill, or both, which changes the instructions of every
  repository that uses the skills, so the user decides.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one Markdown file under `plans/follow-ups/` that holds
    every fact of work that waits until after a merge.
  - **Status line:** one line directly below the title of a protocol page.
    It names the behaviour of the page that is not built yet, and it links
    the follow-up item that owns each missing behaviour.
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
- **Options:**
  - **A.** Change nothing. Each review finds the gaps when it reads the item.
    Effort: Small.
  - **B.** Add a rule to "Keeping an item current": a change that adds a fact
    to an item re-checks every field of the item against it, searches for the
    item that owns the same problem and gives both items a **Related** line,
    re-checks each item that names the changed item or waits for it, and
    calls a cause suspected, with the result that would confirm or reject it,
    until a test, a run, or a read of the code shows it. The fresh check of
    "Checking new items" already finds part of this in a rewrite. B adds the
    change that adds one fact, the items that name or wait for the changed
    item, and the suspected causes. Cost: it covers the item only, not the
    status lines that link it. Effort: Small.
  - **C.** Add a rule to the section "Status lines" of the shared
    `documentation` skill: write the line from the **Problem** of each linked
    item, name each case that the item still owns, and check the line again
    in each change that edits the cases of the item. Cost: it covers the
    status lines only, not the other fields of the item. Effort: Small.
  - **D.** Do B and C in one pull request to the skills repository. Cost: two
    shared skills change. Effort: Small.
  - **E.** Add a rule to the section "Status lines" of the shared
    `documentation` skill: a status line names each gap at the level of the
    page rule that it breaks, and it leaves the exact cases to the item.
    Cost: a reader must open the item to learn the cases. An edit of the
    cases then leaves the line true. Effort: Small.
- **Left out:** A check over item text or over status lines, because the
  `testing` skill says plans never get a test apart from the link check, and
  no test asserts the words of a protocol page.
- **Wider fix:** D. B gives every writer who adds a fact one rule to keep
  the item current, so reviews need not find the same gaps again. C keeps
  each status line that links the item true.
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
  other item joined the line after the item was written.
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
    a later case of the class. They record 30 missing **Related** links, 15 in each, and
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
    keep the links and the status lines of an item true. Neither item waits for
    the other.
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
    at another section. Its option B adds three points to "Checking new
    items", and B here adds a rule to "Keeping an item current". One pull
    request to the skills repository can carry both. Neither item waits for
    the other.
- **Recommendation:** D. One change to the skills keeps both the fields of an
  item and the status lines that link it true. B covers every case from the
  reviews of the 2026-11-22 change. E keeps the lines short, but each reader
  of the page then needs the item.
- **Action:** ask the user, because D changes the shared skills of every
  repository that uses them, and no recorded user decision covers that
  change.
