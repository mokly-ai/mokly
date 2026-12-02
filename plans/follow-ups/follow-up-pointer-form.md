# Item line pointers go stale when code moves

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, finding 111. Option B here is the
  wider fix of that finding, which waits for the user. The branch applied the
  direct fix.
- **Location:** In the shared skills repository `Firna-AI/skills`:
  `skills/plans/templates/follow-up.md`, the placeholder of **Location**, and
  `skills/plans/references/follow-up-items.md`, section "Writing an item".
- **Reason:** The fix changes the shared `plans` skill, which every repository
  that uses the skills follows, and it changes the recorded fix of the item
  that owns the stale pointers.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one Markdown file under `plans/follow-ups/` that
    records work for after a merge and holds every fact that the work needs.
  - **Line pointer:** a `path:line` code span in a follow-up item that names a
    place in the code.
  - **Owner item:** `plans/follow-ups/folder-evidence-line-pointers.md`, the
    open item that records the stale line pointers of other items, so that one
    later change fixes them together.
- **Background:**
  - The follow-up template asks for "Each file path and line" in the
    **Location** of an item. "Writing an item" asks the writer to name the live
    files by path.
  - The item check reads only the items that a commit adds or rewrites.
  - The `documentation` skill tells a change that removes or renames anything
    to search `docs/`, `plans/`, and every `README.md` for its name. It has no
    rule for a line that moves while its name stays. So no rule checks a line
    pointer again when code moves under an item that no commit edits.
  - On 2026-12-02 the owner item lists 64 stale references on the lines of 21
    items. It also lists four earlier repairs of this class, the first four
    previous examples below. Its recorded fix re-anchors each pointer at a
    later commit, with the symbol beside it.
  - On 2026-12-02, commit `750148f8e` of the branch above shifted the line
    numbers of the pointers of four items with the code:
    `authored-asset-generation-race.md`,
    `early-base-capture-evicted-results.md`,
    `background-walk-records-from-kept-facts.md`, and
    `watch-resource-attach-gap.md`. The old numbers already cited unrelated
    lines, so the new numbers did too. The same commit changed a dated record
    of the owner item, which is history.
  - The review fixes of 2026-12-02 found each target of these four items by
    its symbol, and put the symbol beside each pointer.
  - The item check of those fixes found more pointers that commit `750148f8e`
    had written, in `duplicate-head-closure-walk.md`,
    `serve-pass-rereads-unchanged-pages.md`,
    `static-evidence-callback-boundary.md`,
    `native-html-head-usage-overhead.md`, and
    `removed-detail-usage-restore.md`. The code commit `049aee8d7` of the same
    branch then moved their targets. Some of these pointers were already wrong
    when the commit wrote them.
  - The same check found that the commit wrote the pointers of
    `sidecar-loaded-state-selection.md` with no symbol. The fixes of the check
    re-anchored all of these pointers, with the symbol beside each.
  - In this repository, `tests/markdown_links.test.ts` checks the local links
    and their heading anchors in `plans/`.
- **Problem:** A line pointer goes stale when the code above it moves, and no
  rule reads it again. The owner item keeps growing: on 2026-12-02 it lists 64
  stale references in 21 items. A refresh that trusts an old number writes a
  new wrong one, as commit `750148f8e` did.
- **Impact if no action:** A reader who follows a pointer opens the wrong code
  and must search for the target. A wrong pointer can mislead a fix.
- **Root question:** How do the code places of a follow-up item stay correct
  when the code moves?
- **Options:**
  - **A.** Change nothing. The owner item records stale pointers, and a later
    branch re-anchors them. Cost: each code move breaks more lines. Effort:
    Small.
  - **B.** Change the template and "Writing an item". Name each code place by
    its file and its symbol, with no line number. Name each doc place by a
    link to its heading. A code move then cannot make a pointer wrong, and the
    link check already covers the heading links. Cost: a reader searches the file
    for the symbol. The recorded fix of the owner item then drops the lines in
    place of a new anchor. Effort: Small.
  - **C.** Keep the line, and require the symbol beside each code pointer, the
    form that #410 and the review fixes of 2026-12-02 used. A reader finds a
    moved target by its name. Cost: the lines still drift, so the owner item
    still grows. Effort: Small.
- **Left out:** A repository check that compares each cited line with the
  symbol beside it, because the `testing` skill gives plans no test apart from
  the link check. Such a check must read prose to find the symbol, and a new
  gate needs the user.
- **Wider fix:** B. A code pointer then has no line number that can go stale.
- **Previous examples:**
  - The four earlier repairs that the owner item lists:
    - Commit `6e02b32dd` of 2026-11-01 re-anchored the pointers of
      `plans/follow-ups/nested-own-preview-matches.md`. Commit `567b9d1fe`
      (#283) later deleted that item. The
      [item at `6e02b32dd`](https://github.com/mokly-ai/mokly/blob/6e02b32ddb88f3db6bf0ae1b9da44cba2a11e038/plans/follow-ups/nested-own-preview-matches.md?plain=1)
      keeps the repair.
    - On 2026-11-18, the branch
      `calummoore/fu-linked-renderer-stylesheet-root-crva` re-anchored 27
      pointers in nine items.
    - On 2026-11-19, the branch `calummoore/mokly-return-warmup` re-anchored
      seven pointers, with a symbol beside each.
    - On 2026-11-20, #410 re-anchored two pointers, with a symbol beside each.
  - On 2026-11-22, `plans/follow-ups/confined-inputs-line-references.md`
    recorded two line ranges in `plans/follow-ups/confined-postcss-inputs.md`
    that an edit of `docs/protocol/mokly-sidecar-postcss.md` had moved.
  - On 2026-12-02, the cases of the branch above, which **Background** gives.
- **Related:**
  - `plans/follow-ups/folder-evidence-line-pointers.md`: the owner item. Under
    B, its fix names a symbol in place of each stale line.
  - `plans/follow-ups/confined-inputs-line-references.md`: the same class and
    the same fix for doc places. It records two line ranges of a protocol page
    that moved under another item. Its option B replaces them with links to
    the section anchors, as B here does for each doc place.
  - `plans/follow-ups/follow-up-code-lists-go-stale.md`: the same class, item
    text that a later code change makes stale.
  - `plans/follow-ups/follow-up-copies-of-changed-protocol-sections.md`: the
    same class, item text that a later change makes stale. Its option C
    replaces each copied protocol rule with a link to its section. Its
    **Location** also names "Writing an item", which B here changes.
  - `plans/follow-ups/item-fields-after-added-facts.md`: the same section. Its
    **Location** names "Writing an item" of
    `skills/plans/references/follow-up-items.md`, which B here changes.
  - `plans/follow-ups/follow-up-checks-miss-claim-conditions.md`: the same
    template. Its option C adds fields to the placeholders of
    `skills/plans/templates/follow-up.md`, whose **Location** placeholder B
    here changes.
  - The same template, `skills/plans/templates/follow-up.md`. Each item below
    changes another part of it, and one skills branch can carry them together:
    - `plans/follow-ups/follow-up-reason-action-sentence-rule.md`: its option
      B changes the **Reason** and **Action** placeholders.
    - `plans/follow-ups/follow-up-template-workspace-rule.md`: its option B
      changes the body and **Reason** placeholders.
    - `plans/follow-ups/follow-up-effort-grade-mismatch.md`: its option B
      states a rule in the grade line.
    - `plans/follow-ups/closed-experiment-record-kind.md`: its option A adds a
      kind.
    - `plans/follow-ups/follow-up-list-approval-state.md`: its options C and D
      change the **Kind** field.
  - `plans/follow-ups/follow-up-status-line-step.md`,
    `plans/follow-ups/partial-fix-narrows-item.md`, and
    `plans/follow-ups/multi-pull-request-plan-milestones.md`: the other rules
    for the shared skills from the same review.
- **Recommendation:** B. It removes the stale line for every later code move,
  at the cost of one search for each pointer.
- **Action:** ask the user, because B changes the shared skills of every
  repository that uses them and the recorded fix of the owner item.
