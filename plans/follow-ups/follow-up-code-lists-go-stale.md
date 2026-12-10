# Follow-up lists of code places go stale

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-21, from `calummoore/mokly-cheaper-sidecar-describe-dlz0`,
  review round 1: the wider fix of finding 2. Updated on 2026-12-02 on the
  branch `calummoore/element-inspection-answered-follow-ups-b9o4`: the
  **Left out** field names the link check of follow-up paths that Cal approved
  that day. Updated on 2026-12-09 from the branch
  `calummoore/smaller-json-milestone-14-comparison-e5pq`, pull request #816:
  the case of `contract-violation-table-test.md` under **Previous examples**.
- **Location:** `skills/plans/references/follow-up-items.md:160-174`, section
  "Keeping an item current", in the `Firna-AI/skills` repository at commit
  `435da4b` of 2026-12-08.
- **Reason:** The fix is a new rule in the shared `plans` skill, which lives
  in another repository, so no merge of this repository waits for the
  answer.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one Markdown file under `plans/follow-ups/` that
    records work for after a merge. It must hold every fact that its work
    needs.
- **Background:**
  - Some items list every place in the code where a pattern occurs, such as
    each import of a slow module. Their work is only right when the list is
    complete.
  - The `plans` skill updates an item when a change replaces a decision or
    edits a protocol section. The `git-commit` skill updates references when a
    change removes or renames a thing. No rule updates an item when a change
    adds a new place of a listed pattern.
  - Example: `plans/follow-ups/sidecar-boot-and-encoding.md` lists the
    modules that load the Babel parser when a sidecar starts. Pull request
    #413 added a parser import in `packages/mokly/src/sidecar/pnp-json.ts:3`
    on 2026-11-20, and the item did not name it. The review of 2026-11-21
    found the gap, and that branch added the pattern and a `grep` command to
    the item.
- **Problem:** An item that lists the places of a code pattern goes stale when
  a later change adds a new place.
- **Impact if no action:** A reader who fixes only the listed places misses
  the new ones and gets less gain than the item says.
- **Root question:** How does an item that covers every place of a code
  pattern stay complete when later changes add places?
- **Options:**
  - **A.** Change nothing. Each review finds gaps when it reads an item.
    Effort: Small.
  - **B.** Add a rule to "Keeping an item current" in the shared `plans`
    skill: an item that covers every place of a code pattern gives the
    pattern and the command that lists the places, next to the list.
    Effort: Small.
- **Left out:** A check that resolves each code pointer under `plans/`,
  because it cannot see a missing pointer. A test over the code places in item
  text, because the `testing` skill gives plans no test apart from a link
  check. The check that Cal approved on 2026-12-02 in
  `tests/markdown_links.test.ts` is such a link check: each follow-up path in
  a **Related** or **Previous examples** field must name a file that exists.
  It reads no code place.
- **Wider fix:** B. It lets each reader find the current places.
- **Previous examples:**
  - `plans/follow-ups/sidecar-boot-and-encoding.md` missed `pnp-json.ts:3`
    after #413.
  - On 2026-12-08 the branch
    `calummoore/smaller-json-milestones-12-and-4-removed-0l99`, pull request
    #767, added the failed line of Inspect's head in
    `packages/ui/src/inspect-panel/inspect-head-description.tsx`. It writes
    the plain text "Try again". Two lists then missed it: the writers of the
    recovery label in `recovery-label-owned-by-ui.md`, lines 26 to 31 on that
    day, and the failed states in `retry-focus-repeated-failure.md`, line 6
    and option B at line 25. Only the review found them.
  - On 2026-12-09 the branch
    `calummoore/smaller-json-milestone-14-comparison-e5pq`, pull request
    #816, rewrote `crates/mokly-model/src/_tests_/comparison_eligibility_tests.rs`
    when it set the comparison flags to what a reader can select. Its two tests now assert the typed variants
    `ContractViolation::ComparisonEligibility` and
    `ContractViolation::ComponentComparisonEligibility`. The list of the
    variants that no test names in
    [contract-violation-table-test.md](./contract-violation-table-test.md)
    then held these two names too: 25 names, where 23 were right after that
    branch first merged the primary branch
    `calummoore/json-optimisation-plan-4bg8` with `main` at `c11dea03e` the
    same day. The item gave its count command next to its list, as B
    here asks, and the list still went stale, because no rule asked the
    branch to run the command again. The review of that pull request found
    it, and its fix replaced the copied list with a command that prints the
    names.
    [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md)
    records the same case under **Previous examples**, as a case for its
    options D, E and H.
- **Related:**
  - `plans/follow-ups/follow-up-effort-grade-mismatch.md`: another rule for the
    shared `plans` skill from the same review. The two can change the skill in
    one pull request.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md):
    its earlier item-field proposal covered changes that add facts. Cal
    declined that proposal on 2026-12-03. Its status-line question stays open.
  - [plan-template-lacks-status-line-slot.md](./plan-template-lacks-status-line-slot.md):
    another change to the shared `plans` skill: a status-line slot in the
    plan template. One skills pull request can carry both.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    the same code, the section "Keeping an item current" of the shared
    `plans` skill. Its option D adds a rule there for line pointers into
    protocol pages. One pull request to the skills repository can carry both
    rules. Neither item waits for the other.
  - [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md)
    and [vite-items-stale-facts.md](./vite-items-stale-facts.md): later cases
    of the class. The list of the copies of the longest-alias rule in
    `shared-longest-alias-rule.md` went stale. The fix of
    `vite-env-fifo-candidate.md` adds a list of the places that classify an
    env candidate. B here keeps such lists complete.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    the same class, item text that a later change makes stale. One pull
    request can change "Keeping an item current" for both items.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same page, `skills/plans/references/follow-up-items.md`. Its option C
    changes "Writing an item" and "Checking new items" for copied claims
    that lose their conditions.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md):
    the same page. Its option C adds a rule to "Keeping an item current" that
    re-anchors the code pointers that a change moves. One pull request can
    change that section for both items.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same page,
    "Keeping an item current" of `skills/plans/references/follow-up-items.md`.
    Its option B adds a rule there for the merge of a branch. One pull request
    to the skills repository can carry both. Neither item waits for the other.
  - [recovery-label-owned-by-ui.md](./recovery-label-owned-by-ui.md) and
    [retry-focus-repeated-failure.md](./retry-focus-repeated-failure.md): the
    two lists of the case of 2026-12-08 under **Previous examples**. B here
    would give each list its pattern and its command.
  - [hidden-labels-copy-clipping-rule.md](./hidden-labels-copy-clipping-rule.md):
    a later case of the class. Its list of the copies of the clipping rule
    missed three copies that came after 2026-11-29: two package copies and
    one mockup copy. A review added them. B here would give that list its
    pattern and its command.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): the same class. That item records stale facts and lists in follow-up items that a later branch fixes by hand, and B here keeps such lists checkable. Neither item waits for the other.
  - [item-check-skips-fix-scale-and-order-rules.md](./item-check-skips-fix-scale-and-order-rules.md):
    a weak link, the same page at another section. Its option B adds five
    points to "Checking new items" of `skills/plans/references/follow-up-items.md`,
    and B here adds a rule to "Keeping an item current" of the same page. One
    pull request to the skills repository can carry both. Neither item waits
    for the other.
  - [items-quote-moved-crate-versions.md](./items-quote-moved-crate-versions.md):
    the same page at the same section. Its option D adds a rule to "Keeping an
    item current" for the crate names that a lock update moves, and B here
    adds a rule to the same section. One pull request to the skills
    repository can carry both. Neither item waits for the other.
  - [replaced-choices-stay-in-live-plan-text.md](./replaced-choices-stay-in-live-plan-text.md): a rule for the same search. Its option A extends "Keeping an item current" in the shared `plans` skill to the live content of the plan, and its recommended option C puts the search by subject and old choice in "Removals and renames" of the shared `git-commit` skill instead. One pull request to the skills repository can carry both.
  - `plans/follow-ups/follow-up-code-pointers-go-stale.md`: a weak link, the same section "Keeping an item current", for item pointers into code that a change moves.
  - [`plans/follow-ups/active-plans-name-deleted-items.md`](https://github.com/mokly-ai/mokly/blob/f44456779a6728269a41c26433df633c8d2a1d86/plans/follow-ups/active-plans-name-deleted-items.md), which #705 resolved on 2026-12-04: options that conflicted. Its option B would have extended the follow-up path check of `tests/markdown_links.test.ts` to the live text of active plans. Cal chose its option A on 2026-12-04, which adds no check, so the conflict with **Left out** here is gone.
  - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md): the same page. Its option B changes the item check of `follow-up-items.md`, beside the section that option B here changes.
  - [item-check-skips-layout-rules.md](./item-check-skips-layout-rules.md): the same template and `references/follow-up-items.md` of the `plans` skill. That item asks which step of the shared skills catches an item that breaks a rule of the item layout. Neither answer depends on the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md):
    the same class, item text that a later code change makes stale, and the
    same file, `skills/plans/references/follow-up-items.md`. Its option B
    asks for a symbol beside each code pointer. One pull request to the
    skills repository can carry both rules. Neither item waits for the other.
  - [closure-read-items-stale-facts.md](./closure-read-items-stale-facts.md):
    a later case of the class. Its **Problem** says that the graph item
    misses a reader of its hand-off that #664 added. B here keeps such lists
    complete. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): the same cause. That item corrects lists of code places in other items that went stale. Neither item waits for the other.
  - [contract-violation-table-test.md](./contract-violation-table-test.md):
    a case of this item, which **Previous examples** here record. Its list of
    the variants that no test names went stale on 2026-12-09, although it gave
    its count command next to the list. Neither item waits for the other.
  - [warning-subject-type-picked-by-hand.md](./warning-subject-type-picked-by-hand.md):
    a weak link, the same class. Its option D ends with a step that gives the
    pattern and the `grep` command that list every line outside the tests that
    names an `Entry` or a `Component` warning subject: the producers, the
    matches that read a subject, and the restore of a stored subject. That item thus applies B here to one item. Neither item
    waits for the other.
- **Recommendation:** B. One sentence keeps such lists checkable.
- **Action:** decide after merge, because B changes a rule of the shared
  skills that the user merged, and no answer of the user covers it.
