# New items lack their status line link

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, finding 58. Option B here is the
  wider fix of that finding, which waits for the user. The branch applied the
  direct fix.
- **Location:**
  - `skills/plans/references/follow-up-items.md` in the shared skills
    repository `Firna-AI/skills`, sections "Adding an item" and "Checking new
    items".
  - `docs/protocol/mokly-viewer-appearance.md:55-61`, a page that still lacks
    the status line of its follow-up item.
- **Reason:** The fix changes the shared `plans` skill in `Firna-AI/skills`,
  which every repository that uses the skills follows.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one Markdown file under `plans/follow-ups/` that
    records work for after a merge and holds every fact that the work needs.
  - **Status line:** one line directly below the title of a protocol,
    architecture, or README page. It says which behaviour of the page is not
    built yet, and it links the plan milestone or the follow-up item that
    owns it.
  - **Item check:** the fresh read-only check that "Checking new items" of
    the `plans` skill asks for before a commit that adds or rewrites items.
- **Background:**
  - `AGENTS.md` says that a page whose behaviour is not implemented yet
    starts with a status line. Commit `f4f0082fd` (#353, 2026-11-19) points
    that rule to the `documentation` skill.
  - The `documentation` skill, section "Status lines", says that a status line
    links the owner of each missing behaviour. When the line links a follow-up
    item, the page goes in the **Done when** field of that item.
  - The follow-up template ends an item with **Done when** when a status line
    links it. "Working on an item" says that the commit that closes an item
    removes or narrows each status line that links it.
  - No step of "Adding an item" asks the writer of a new item to link it from
    the status line of a page whose rule the code does not meet. The prompt
    of "Checking new items" asks no such question either.
  - Three items since 2026-11-23 missed the link. The previous examples below
    list them.
- **Problem:** A writer who adds an item for a rule that the code does not meet
  does not link the item from the status line of that page. The class repeats,
  because no step asks for the link at the moment of writing.
- **Impact if no action:** A reader of the page trusts a rule that the code
  does not meet, and does not find the work that owns the gap. The commit that
  closes the item finds no status line to narrow.
- **Root question:** How does each follow-up item that owns an unmet rule of a
  page get a link from the status line of that page?
- **Options:**
  - **A.** Change nothing. A review finds a missing link when it reads the
    page. Cost: the gap stays until then, and three items missed it in ten
    days. Effort: Small.
  - **B.** Add a step to "Adding an item" in
    `skills/plans/references/follow-up-items.md`. The step applies when an item
    owns a rule of a protocol, architecture, or README page that the code does
    not meet. The same commit then links the item from the status line of
    that page, and the item gets a **Done when** that names the page. Add the
    same question to the prompt of "Checking new items". Cost: one more
    question in each item check. Effort: Small.
  - **C.** Do B, and put the same rule in the placeholder of the **Done when**
    slot of `skills/plans/templates/follow-up.md`, so that the writer meets it
    in the template too. Cost: a longer placeholder. Effort: Small.
- **Left out:** A check that matches items with status lines. Which item owns
  a rule of a page is a judgment that no check can read, and a new lint needs
  the user.
- **Wider fix:** B. It adds the link at the moment the item is written, for
  every page and every gap.
- **Previous examples:**
  - `plans/follow-ups/document-other-scheme-change-mark.md`, added on
    2026-11-23. `docs/protocol/mokly-viewer-appearance.md:55-61` describes the
    change mark of another scheme, which the viewer never derives, and the
    page has no status line that links the item. The item has no **Done
    when**. This case was outside the review of 2026-12-02, so it is still
    open.
  - `plans/follow-ups/serve-skips-offers-of-rerendered-views.md` and
    `plans/follow-ups/serve-store-index-limit.md`, added on 2026-12-02 by
    commits `d50477642` and `750148f8e`. Each owns a rule of
    `docs/protocol/mokly-render-store.md` that Serve does not meet, and the
    status line of the page did not link them. The review fixes of 2026-12-02
    gave each item a **Done when**. Their commit `049aee8d7` linked both items
    from the status line of `docs/protocol/mokly-render-store.md`. It also
    linked `serve-skips-offers-of-rerendered-views.md` from the status line of
    `docs/architecture/rust-core.md`.
- **Related:**
  - `plans/follow-ups/document-other-scheme-change-mark.md`: the open case.
    Its page needs a status line that links it, and the item needs a **Done
    when** that names the page. A branch can fix it without this rule.
  - `plans/follow-ups/follow-up-checks-miss-claim-conditions.md`,
    `plans/follow-ups/follow-up-reason-action-sentence-rule.md`,
    `plans/follow-ups/follow-up-code-lists-go-stale.md`,
    `plans/follow-ups/item-fields-after-added-facts.md`,
    `plans/follow-ups/follow-up-copies-of-changed-protocol-sections.md`, and
    `plans/follow-ups/follow-up-list-hides-item-choices.md`: the same page,
    `skills/plans/references/follow-up-items.md`. Each changes the prompt of
    the item check or a section of the page, so one skills branch can carry
    them together.
  - `plans/follow-ups/follow-up-list-approval-state.md`: the same section,
    "Adding an item", which B here changes. Its options C and D also change
    the template that C here changes.
  - The same template, `skills/plans/templates/follow-up.md`, whose **Done
    when** placeholder C here changes. Each item below changes another part of
    it:
    - `plans/follow-ups/follow-up-template-workspace-rule.md`: its option B
      changes the body and **Reason** placeholders.
    - `plans/follow-ups/follow-up-effort-grade-mismatch.md`: its option B
      states a rule in the grade line.
    - `plans/follow-ups/closed-experiment-record-kind.md`: its option A adds a
      kind.
  - `plans/follow-ups/partial-fix-narrows-item.md`,
    `plans/follow-ups/follow-up-pointer-form.md`, and
    `plans/follow-ups/multi-pull-request-plan-milestones.md`: the other rules
    for the shared skills from the same review.
- **Recommendation:** B. One step and one check question catch the missing link
  at the moment of writing, for every page.
- **Action:** ask the user, because B changes the shared skills of every
  repository that uses them.
