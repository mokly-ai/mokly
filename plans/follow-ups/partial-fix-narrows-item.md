# A partial fix deletes its whole item

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, finding 107. Option B here is the
  fix of the process class of that finding, which waits for the user. The
  branch restored the item that it had deleted.
- **Location:** `skills/plans/references/follow-up-items.md` in the shared
  skills repository `Firna-AI/skills`, sections "Working on an item" and
  "Checking new items".
- **Reason:** The fix changes the shared `plans` skill in `Firna-AI/skills`,
  which every repository that uses the skills follows.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one Markdown file under `plans/follow-ups/` that
    records work for after a merge and holds every fact that the work needs.
  - **Root question:** the question of an item that its options answer, in
    the words of its goal.
  - **Render store:** the on-disk store of rendered documents in the user's
    cache directory, which a later command reads in place of a new render.
  - **Head capture:** the bounded in-memory store of the head views that
    `build` and `publish` fill when they render and check every view, before
    they write any output file. A later step reads a dropped view again.
  - **Offer:** a request of the render graph to save one rendered document in
    the render store. The writer of the store can drop an offer.
- **Background:**
  - "Working on an item" in `skills/plans/references/follow-up-items.md` says:
    "The branch that fixes an item deletes its file." It gives no rule for a
    branch that fixes only part of an item.
  - The plan `plans/remote-render-cache.md` has two stages. Its stage 1 lets
    `mokly build` and `mokly publish` read and write the render store.
  - On 2026-12-02, commit `cdd2fa419` of the branch above deleted
    `plans/follow-ups/head-capture-overflow-renders-twice.md`. Its message
    said that stage 1 fixes it, because a view that the head capture drops is
    read back from the render store and renders once.
  - The render store writer still drops some offers, so some dropped views
    still render twice. One run shows it:
    - The run used a release build of the CLI at commit `2252c571e`. It
      deleted the Mokly cache first, then ran
      `mokly build --no-changes --debug-timings` on the catalogue of the
      repository `Firna-AI/conductive` at `9c2f1198a`.
    - The Node render process rendered 7,158 documents for 6,884 views. The
      writer of the render store dropped 349 offers.
  - The plan also claimed that each view renders at most once in each
    command.
  - The review of 2026-12-02 restored the item and narrowed it to the cases
    that stage 1 leaves. It also corrected the plan and the two items that
    copied the claim: `plans/follow-ups/follow-up-checks-miss-claim-conditions.md`
    and `plans/follow-ups/sidecar-loaded-state-selection.md`.
- **Problem:** A branch that fixes part of an item can delete the whole item
  as fixed. No step asks whether its evidence answers the root question of the
  item for each case that the item names.
- **Impact if no action:** The remaining work loses its owner, and the plan
  and other items report a stronger result than the code and the measurements
  support.
- **Root question:** How does a branch that fixes part of a follow-up item keep
  the rest of the work owned?
- **Options:**
  - **A.** Change nothing. A review finds an item that a branch deleted too
    early. Cost: the remaining work has no owner until then. Effort: Small.
  - **B.** Add a rule to "Working on an item". A branch deletes an item only
    when its evidence answers the root question for each case that the item
    names. A branch that fixes part of an item narrows the item to the rest. Add the same question to the prompt of "Checking new items".
    Cost: one more question in each item check. Effort: Small.
  - **C.** Ask the review of each branch to check each follow-up item that the
    branch deletes, in the `implementation-review` skill. Cost: it finds an
    early deletion only after the push, and the fix then needs a fix round.
    Effort: Small.
- **Left out:** A test or a lint over item text, because the `testing` skill
  gives plans no test apart from the link check.
- **Wider fix:** B. It asks the question at the moment of the deletion, for
  every item.
- **Previous examples:** Commit `cdd2fa419` of 2026-12-02, above. No earlier
  case was found.
- **Related:**
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the case. The
    restored item lists each cause of the repeats that stage 1 leaves.
  - `plans/follow-ups/follow-up-checks-miss-claim-conditions.md`: the same
    class of claims that pass their evidence. Its options B and C change the
    prompt of "Checking new items", which B here also changes.
  - `plans/follow-ups/follow-up-status-line-step.md`,
    `plans/follow-ups/follow-up-pointer-form.md`, and
    `plans/follow-ups/multi-pull-request-plan-milestones.md`: the other rules
    for the shared skills from the same review.
  - `plans/follow-ups/follow-up-list-hides-item-choices.md`: the same section,
    "Working on an item". Its option C tells the branch that fixes an item to
    move each open choice to its own item first, and B here adds a rule for
    the branch that fixes part of an item.
  - `plans/follow-ups/follow-up-reason-action-sentence-rule.md`: the same
    prompt. Its option B adds a limit to the prompt of "Checking new items",
    which B here also changes.
  - `plans/follow-ups/item-fields-after-added-facts.md`,
    `plans/follow-ups/follow-up-code-lists-go-stale.md`,
    `plans/follow-ups/follow-up-copies-of-changed-protocol-sections.md`, and
    `plans/follow-ups/follow-up-list-approval-state.md`: the same page,
    `skills/plans/references/follow-up-items.md`, which B here changes. One
    skills branch can carry these changes together.
  - `plans/follow-ups/review-missed-tick-rule.md`: the same skill. Its option
    C adds a rule to the `implementation-review` skill, which C here also
    changes.
- **Recommendation:** B. One rule and one check question keep each remaining
  case owned, at the moment a branch deletes an item.
- **Action:** ask the user, because B changes the shared skills of every
  repository that uses them.
