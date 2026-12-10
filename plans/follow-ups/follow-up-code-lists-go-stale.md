# Follow-up lists of code places go stale

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-21, from `calummoore/mokly-cheaper-sidecar-describe-dlz0`,
  review round 1: the wider fix of finding 2. Updated on 2026-12-02 on the
  branch `calummoore/element-inspection-answered-follow-ups-b9o4`: the
  **Left out** field names the link check of follow-up paths that Cal approved
  that day.
- **Location:** `skills/plans/references/follow-up-items.md`, section "Keeping
  an item current", in the `Firna-AI/skills` repository.
- **Reason:** The fix is a new rule in the shared `plans` skill, which changes
  the instructions of every repository that uses the skills, so the user
  decides.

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
- **Previous examples:** `plans/follow-ups/sidecar-boot-and-encoding.md`
  missed `pnp-json.ts:3` after #413.
- **Related:**
  - `plans/follow-ups/follow-up-effort-grade-mismatch.md`: another rule for the
    shared `plans` skill from the same review. The two can change the skill in
    one pull request.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md):
    its earlier item-field proposal covered changes that add facts. Cal
    declined that proposal on 2026-12-03. Its status-line question stays open.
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
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md): the same page, `skills/plans/references/follow-up-items.md`. Its option C changes "Writing an item" and "Checking new items" for copied claims that lose their conditions.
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
- **Recommendation:** B. One sentence keeps such lists checkable.
- **Action:** ask the user, because B changes the shared skills of every
  repository that uses them.
