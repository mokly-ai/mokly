# Follow-up list hides pending user choices

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-10-30, from PR #247, the check of finding 3 in review
  round 3.
- **Location:** None in this repository. The work is in the external
  repository `futex-ai/skills`, at commit `53aad7c`:
  `skills/plans/templates/follow-up.md:4`,
  `skills/plans/references/follow-up-items.md:10-17` and `:110-116`,
  `skills/plans/scripts/follow-ups.sh:42-49` and `:59-63`,
  `skills/plans/SKILL.md:164-171`, and `tests/follow_ups_test.sh:24-28`.
- **Reason:** The user took this work for a separate workspace on 2026-11-03, and the fix changes the shared skill workflow outside Mokly, so it waits until after the merge for the user.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one file under `plans/follow-ups/` that records work
    that waits until after a merge.
  - **Origin:** where an item came from, for example a review finding, a
    problem outside a review's scope, or a task of a deleted plan.
  - **Approval state:** what the item waits on. Either an agent may do the
    work after the merge, or the user must choose first.
  - **Action:** the last field of an item. `fix after merge, apply {letter}`
    lets a later branch do the work. `ask the user, because {condition}`
    waits for the user.
  - **Listing helper:** `skills/plans/scripts/follow-ups.sh`, which lists the
    open items with their Kind and does not read their Action.
- **Background:**
  - Mokly uses the shared skills of `Firna-AI/skills`, as the intro of
    `AGENTS.md` says. GitHub redirects the old name `futex-ai/skills` to it.
    When this item was added, the installed `plans` skill equalled
    that repository at commit `f846559`. Later on 2026-10-30 the installed
    skills moved to commit `2bfecb3`, and then to commit `53aad7c`, which
    adds the priority score. At `53aad7c` the template still has the same
    four Kind values.
  - At commit `53aad7c`, the template's Kind line,
    `templates/follow-up.md:4`, allows four values. Two name an origin:
    Outside the scope and Post-merge task. Two name an approval state: Fix
    after merge and Needs decision.
  - At commit `53aad7c`, the review-fix rule gives a problem outside the
    review scope the full item layout, at
    `skills/implementation-review/references/review-fix-rule.md:219-220`.
    So its Action can be `fix after merge` or `ask the user`.
  - At commit `53aad7c`, the listing helper reads the grades, Kind, and the
    title, at lines 42-49. It prints `[Kind]` at lines 59-63, and it never
    reads Action. It lists the items by priority score, then severity, then
    path, at lines 69-70. `tests/follow_ups_test.sh:24-28` pins that output.
  - At commit `2bfecb3`, the helper read Severity, Kind, and the title at
    lines 27-37, printed `[Kind]` at line 39, and listed the items by
    severity, then path. `tests/follow_ups_test.sh:23-27` pinned that
    output.
  - The Action field stays the authority on what an item waits on.
  - An item with Kind Outside the scope can have Action `ask the user`.
    Its list entry shows only `[Outside the scope]`.
  - An item with the same Kind and Action `fix after merge, apply A` shows
    the same tag, although an agent may fix it without the user.
- **Problem:** Kind mixes origin and approval state. The list shows the
  same tag for outside-scope items with different Actions. A reader cannot
  identify their pending user choices from the list.
- **Impact if no action:** A reader who scans the list for Needs decision
  misses pending user choices. Decisions then stay open longer, or an agent
  starts work that waits for the user.
- **Root question:** How can a reader of the follow-up list see which items
  wait for the user's choice?
- **Options:**
  - **A.** Keep the current list. Readers open each item and read its
    Action. Pending choices stay hidden in the list. Effort: Small.
  - **B.** Keep Kind. Make the listing helper read the outcome of the
    existing Action field, the words before its first comma. Read the top-level field. Print the
    outcome beside the Kind, for example
    `[Outside the scope | ask the user]`. Print only
    the Kind for an item without Action, such as a post-merge task. Update
    the exact output cases of `tests/follow_ups_test.sh`. The change stays
    under 30 lines of the existing helper and adds no file. The list then
    depends on the fixed wording of the Action outcomes, and the template
    keeps the mixed Kind field. The helper must read only the top-level
    Action field, the line that starts with `- **Action:**`. At commit
    `53aad7c` its reader takes the first `**Label:** ` text on any line, and
    the Terms entry of this item has the same label. Effort: Small.
  - **C.** Keep one Kind field, and give a pending choice precedence: an item
    whose Action is `ask the user` has Kind Needs decision, whatever its
    origin. Keep the origin in the Added line. Change the wording of the
    template and the reference, and re-mark the existing items. The origin
    then lives only in prose, and Kind still repeats the Action outcome, so
    the two can disagree. Effort: Small.
  - **D.** Replace Kind with two fields, Origin and Approval state. The
    helper reads Kind while the new fields are absent, so old items still
    list during the move. Update the template, the reference, the `plans`
    skill, the helper, and its tests. Each repository that uses the skill
    then migrates its open items. A shared format change with a migration
    is Large. The new field repeats the Action outcome. Effort: Large.
- **Left out:**
  - A helper flag that lists only the waiting items. It is a narrower form
    of B, and it hides the rest of the list.
  - A hand-kept index of pending choices. The `plans` skill keeps no index
    file, and an index goes stale.
  - A check that fails an item whose Kind and Action disagree. It adds a
    gate, which needs the user, and it keeps two fields for one fact.
- **Wider fix:** B. The list then takes the approval state from Action, the
  one field that holds it, so no Kind value can hide it again.
- **Previous examples:**
  - The Mokly migration of commit `0ee5e459` moved 145 items to the layout
    of shared skills commit `f846559`. 52 of them have Kind Outside the
    scope, and 29 of those end with `ask the user`. The list shows none of
    those 29 as waiting.
  - In the same migration, several items needed a Kind correction by hand
    to match a dated user choice.
  - The shared template, `templates/follow-up.md:4` at commit `53aad7c`, sets
    the mixed field for every repository.
- **Related:**
  - [plan-template-lacks-status-line-slot.md](./plan-template-lacks-status-line-slot.md):
    another change to the shared `plans` skill: a status-line slot in the
    plan template. One skills pull request can carry both.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    the same code. Its option B adds a report mode to the listing helper,
    whose list option B here changes.
  - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md):
    the same field. Its option B limits the **Action** field to one
    sentence. Option B here reads the outcome of that field, the words
    before its first comma.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same page. Its option C adds a rule for copied claims to
    `references/follow-up-items.md` and fields to the placeholders of
    `templates/follow-up.md`, where C and D here change the wording of the
    Kind field. One pull request to the skills repository can carry both.
    Neither item waits for the other.
  - [follow-up-list-hides-item-choices.md](./follow-up-list-hides-item-choices.md):
    the same fix. Its option B also makes `follow-ups.sh` print the outcome
    of each **Action** line beside the kind, as option B here does. Both ask
    how the list shows pending choices, so one change of the script can
    serve both. Neither item waits for the other.
  - [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md):
    a weak link, the same script. Its option B changes the score of
    `follow-ups.sh`, and option B here changes its list. Neither item waits
    for the other.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md):
    a weak link, the same page. Its option B adds a rule to "Keeping an item
    current" of `references/follow-up-items.md`. Neither item waits for the
    other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): a weak link, the
    same page `references/follow-up-items.md` at other sections. Its option B
    adds four upkeep rules there. One pull request to the skills repository can
    carry both. Neither item waits for the other.
  - [item-check-skips-fix-scale-and-order-rules.md](./item-check-skips-fix-scale-and-order-rules.md):
    a weak link, the same script. Its option D marks an item whose **Action**
    applies another letter than its **Wider fix**, so it reads the same
    **Action** field that option B here prints. One change of the script can
    carry both. Neither item waits for the other.
  - [option-order-conflicts-with-added-letters.md](./option-order-conflicts-with-added-letters.md):
    a weak link, the same template at other placeholders. Its options B, D
    and E change the **Options** placeholder of
    `skills/plans/templates/follow-up.md`, and C and D here change the Kind
    field. One pull request to the skills repository can carry both. Neither
    item waits for the other.
  - [added-waits-keep-stale-outcomes.md](./added-waits-keep-stale-outcomes.md): a weak link, the same script. Its option C prints each item that an item waits for beside the kind in `scripts/follow-ups.sh`, where B here prints the outcome of the **Action**. One pull request to the skills repository can carry both. Neither item waits for the other.
  - [one-way-related-links-recur.md](./one-way-related-links-recur.md): a weak link, the same script. Its option F adds a report of one-way **Related** links to `scripts/follow-ups.sh`, where B here prints the outcome of the **Action**. One pull request to the skills repository can carry both. Neither item waits for the other.
  - [closed-experiment-record-kind.md](./closed-experiment-record-kind.md): the same field and the same script. Its option A adds a value of the **Kind** field and changes the open count of `scripts/follow-ups.sh`, and options C and D here change or replace that field. The change that lands second keeps the value of the other. Neither item waits for the other.
  - [item-check-skips-layout-rules.md](./item-check-skips-layout-rules.md): a weak link. Its option C extends `follow-ups.sh` to mark items that break a rule of the item layout, and this item also changes that script. Neither answer depends on the other.
- **Recommendation:** B. It shows every pending choice at once,
  reads the field that is already the authority, and needs no migration.
  D best separates origin and approval state as data, but it is Large, and
  its new field repeats the Action outcome.
- **Action:** decide after merge, because the user does this work in a separate
  workspace, as the user said on 2026-11-03. No agent starts it. Delete this
  item after the change to `futex-ai/skills` lands.
