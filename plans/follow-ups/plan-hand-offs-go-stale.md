# Plan hand-offs go stale when work completes

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 1:
  the wider fixes F and E of the check of finding 203, which are options A
  and B here.
- **Location:** In the shared skills repository `Firna-AI/skills`:
  - the section "TODOs" of `skills/plans/SKILL.md`, the rule that the commit
    that completes a milestone removes or narrows each status line that
    links it, for option B;
  - the section "Live and history" of `skills/plans/SKILL.md`, for option A;
  - the section "Removals and renames" of `skills/git-commit/SKILL.md`, the
    stale-reference rule, which this item does not change.
- **Reason:** Each option changes rules of the shared skills, which every
  repository that uses them follows, and no recorded user decision covers
  the change.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **State sentence:** a sentence of live plan text, outside the Status
    paragraph and the TODOs, that says that a part of the work is not built
    yet.
  - **Hand-off:** a sentence of live plan text that names the milestone that
    builds a part of the work.
  - **Live plan text:** in an active plan, every part except the completed
    milestones and the checked TODOs, as the section "Live and history" of
    the `plans` skill says.
  - **Closing commit:** the commit that completes a milestone of a plan,
    because it ticks the last unchecked TODO of that milestone.
- **Background:**
  - A branch may change the words of live plan text. The completed
    milestones and the checked TODOs are history, whose words stay.
  - The closing-commit rule of the `plans` skill removes or narrows each
    status line that links the milestone. It searches `docs/` and every
    `README.md` for links to the milestone heading. It does not search the
    plan itself.
  - The stale-reference rule of the `git-commit` skill applies only when a
    change removes or renames a feature, test, fixture, scenario, command, or
    file.
  - The alignment rule in the opening paragraph of the `documentation` skill
    covers docs, protocol docs, mockups, and every `README.md`, and not
    plans. Its table of content homes names `plans/` and `plans/follow-ups/`
    as the homes of a plan and of follow-up items. Apart from that table, the
    skill names `plans/` only for the search after a removal or a rename, and
    for pending behaviour that a plan records.
  - On 2026-12-08 commit `22c546e9c` wrote two sentences into a design call
    of 2026-12-04 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md). The state sentence was "No
    hover outline reads `clickCopy` yet, and no control calls `scrollToCopy`
    yet." The hand-off was "Milestone 8 draws the hover outline with that
    copy, and Milestone 19 wires the press and the scroll of a row."
  - On 2026-12-08 Milestone 8 of that plan built that hover outline. Its
    closing sweep updated the Status paragraph of the plan and the follow-up
    items, but not the design call. So the call said that no hover outline
    reads `clickCopy`, which was false. A review of that branch found it, and
    the fix deleted both sentences, so the Status paragraph holds that state
    alone.
- **Problem:** No rule keeps a state sentence or a hand-off in live plan text
  true when the milestone that builds the work completes. In the case above,
  a false state sentence stayed in a design call after its milestone was
  built.
- **Impact if no action:** A reader of the plan, such as the implementor of a
  later milestone, plans from a wrong state of the code.
- **Root question:** How does the live text of a plan stay true about what is
  built when a milestone completes?
- **Options:**
  - **A.** Add a writing rule to the section "Live and history" of the
    `plans` skill: live plan text outside the Status paragraph and the TODOs
    gives the state of the code only as a dated fact, or as the milestone
    that builds the work, such as "Milestone 17 states the rule, and
    Milestone 8 builds it". Both forms stay true when a milestone completes.
    Cost: a change of a shared skill, and older sentences stay until a branch
    edits them. Effort: Small.
  - **B.** Extend the closing-commit rule of the section "TODOs" of the
    `plans` skill: also search the live text of the plan for the milestone's
    name, and rewrite each hand-off to that milestone, and each state
    sentence beside it, as a record, or delete them. A hand-off names its
    milestone, so the search finds it in any words. A state sentence that
    stands alone names no milestone, so the search misses it. Cost: a change
    of a shared skill, and one more search at each closing commit. Effort:
    Small.
  - **C.** Do A and B. A stops a new state sentence where it starts, and B
    catches a hand-off that a writer still leaves, with the state sentence
    beside it. Cost: both changes of the shared skill, the costs of A and of
    B together. Effort: Small.
  - **D.** Do C, and add a report-only script to the shared `plans` skill
    that lists the live lines of a plan that name a milestone, which the
    closing commit runs for the search of B. Cost: a new script and its test
    in the skills repository, for a search that a text search already does.
    Effort: Medium.
- **Left out:**
  - A search for the word "yet" at the closing commit. It misses a state
    sentence in other words, such as "is not built", and a hand-off, which
    needs no "yet". A stops new state sentences in any words, and B finds the
    hand-offs, so C is better on every point.
  - A dated note below the stale sentence. The plan uses that form for a
    later detail of a call, but the false sentence stays above the note, so
    it fails the goal.
  - A fix of each hand-off sentence alone. It is a direct fix of one case,
    and A states the same form as a rule for every plan.
  - Change nothing. It fails the goal, because the next closing commit can
    leave the same kind of sentence.
- **Wider fix:** C. A removes the undated state sentence where it starts, and
  B, its detection part, catches a hand-off that a writer still leaves.
- **Previous examples:** Commit `22c546e9c` wrote the sentences of the
  **Background**, and Milestone 8 left them false. In the other direction,
  `plans/follow-ups/moved-findings-leave-pages-without-status-lines.md`
  records a closing commit that left part of its milestone's work to later
  milestones with no TODO there.
- **Related:**
  - `plans/follow-ups/follow-up-protocol-pointers-by-section.md`: the same
    cause, from the same review: a branch does not search the live text of
    its own plan, there for line pointers and here for state sentences. Both
    propose a rule of the `plans` skill, so one skills pull request can carry
    both. Neither item waits for the other.
  - `plans/follow-ups/move-rules-miss-comments-and-pictures.md`: a weak link.
    Its option B extends the section "Removals and renames" of the
    `git-commit` skill, which **Location** here names. Neither item waits for
    the other.
  - `plans/follow-ups/item-check-skips-layout-rules.md`: a weak link. Both
    items change the shared `plans` skill, so one skills pull request can
    carry both answers. Neither item waits for the other.
  - `plans/follow-ups/moved-findings-leave-pages-without-status-lines.md`:
    the same class, the state of work that moves across milestones. Its
    option C makes a closing commit add a TODO to the milestone that takes
    the rest of the work, and this item keeps the hand-off true after that
    milestone completes. One skills branch can carry both. Neither item
    waits for the other.
  - `plans/follow-ups/plan-template-assumes-one-pull-request.md`: a weak link, the same class: live plan text that a later change makes false. Its options D and E change the closing TODOs of the plan template, and B here extends the closing-commit rule of the same plans. One pull request to the skills repository can carry both.
- **Recommendation:** C. A prevents most cases at the time of writing, and B
  finds the rest at each closing commit, for two sentences in one skill.
- **Action:** ask the user, because each option changes rules of the shared
  skills that every repository that uses them follows, and no recorded user
  decision covers the change.
