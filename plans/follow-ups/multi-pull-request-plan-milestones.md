# Milestone dependencies miss pull requests and open answers

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, finding 108. Option B here is the
  wider fix of that finding, which waits for the user. The branch applied the
  direct fix. Round 2 of the same review, on the same day, added option F of
  its finding 202 as option D here, with finding 202 as a second example.
- **Location:** In the shared skills repository `Firna-AI/skills`:
  - `skills/plans/SKILL.md`, sections "Milestones", with the rule of the
    `Depends on:` line, and "Completion boundary".
  - `skills/plans/references/deleting-a-plan.md`, the list "Keep the plan in
    these cases".
  - `skills/plans/templates/plan.md`.
  - `skills/finish-work/SKILL.md`, the rule on when the pull request opens.
  - `skills/delegating/SKILL.md`, section "Workspaces across machines", the
    rule that a milestone starts when each milestone on its `Depends on:`
    line has merged.
- **Reason:** The fix changes the shared `plans`, `finish-work`, and
  `delegating` skills, which every repository that uses the skills follows.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Plan:** one file under `plans/` that records the milestones, TODOs, and
    decisions of one change.
  - **Milestone:** a unit of a plan with a TODO list and a `Depends on:` line
    that names the milestones that it needs.
  - **Open item:** a decision of a plan, or a follow-up item, that waits for
    the answer of the user.
- **Background:**
  - The `plans` skill gives each milestone a `Depends on:` line and makes the
    merge of the pull request the completion boundary.
  - For a plan whose work lands in more than one pull request, the skill has
    one rule, and it covers only the deletion of the plan.
    `skills/plans/references/deleting-a-plan.md` says: "Each earlier pull
    request keeps the plan. The last one deletes it." No rule keeps the
    milestones of one pull request out of the dependencies of another.
  - `skills/finish-work/SKILL.md` says: "When a finding waits for the user, do
    not open the pull request." So each open finding of a review holds the
    pull request, also a finding about a later part of the plan.
  - `plans/remote-render-cache.md` lands in two pull requests: stage 1, the
    local render store in `mokly build` and `mokly publish`, then stage 2, the
    remote cache exchange and its Mokly Cloud receiver.
  - Three stage 2 decisions of that plan wait for the user: how a project
    replaces a wrong cached document, the words that name the shared cache
    right, and the line under the Branch field of the token screens.
  - Before the review fixes of 2026-12-02, the stage 1 code milestone,
    Milestone 3, depended on the documentation milestone, Milestone 2. That
    milestone still held TODOs that wait for the three open decisions.
  - The stage 1 verification milestone, Milestone 4, depended on Milestone 3.
    Milestone 3 then held an unchecked TODO that the code already did: the
    read of a view that a capture dropped back from the render store.
  - The review findings about stage 2 pages that wait for the user also hold
    the stage 1 pull request under the rule above.
  - Commit `a9d4a58b2` of the review fixes applied a direct fix. It moved the
    TODOs of the three open decisions to two new milestones after the stage 1
    verification: Milestone 4.1, their mockups, and Milestone 4.2, their docs.
    It also ticked the TODO that the code already did.
  - The new numbers avoid a renumber of the stage 2 milestones, Milestones 5
    to 8. They build the cache exchange in `mokly publish`, the render cache
    in Mokly Cloud, the writer right in the token screens, and the cache use
    of cloud builds. At commit `f5754f8d5`, 27 status-line links in 22 files
    point at the anchors of these four milestones.
  - Whether the stage 1 pull request may open while the stage 2 decisions and
    findings stay open is a separate question for the user.
  - Stage 2 of the same plan planned Milestone 5 and Milestone 6 to run in
    parallel. Milestone 5 owned the wire types that the receiver of Milestone
    6 needed, but Milestone 6 did not depend on Milestone 5.
  - At finding 202, six open items could change what Milestones 5, 6, or 8
    build, and no milestone named them:
    - The writer right:
      `plans/follow-ups/render-cache-default-branch-writes.md`.
    - The window of answered packs:
      `plans/follow-ups/render-cache-answered-pack-window.md`.
    - The entry encryption:
      `plans/follow-ups/render-cache-entry-encryption.md`.
    - The store keys of other checkouts:
      `plans/follow-ups/render-store-key-checkout-paths.md`.
    - The scopes of ended references:
      `plans/follow-ups/render-cache-ended-reference-scopes.md`.
    - The cache waits of cloud builds:
      `plans/follow-ups/render-cache-waits-and-build-deadline.md`.
  - Fix round 2 added a seventh item that changes Milestone 8, the check of
    a cloud build during its cache upload:
    `plans/follow-ups/cloud-build-check-waits-for-cache-upload.md`.
  - A `Depends on:` line names only milestones. The `delegating` skill starts
    a milestone "when each milestone on its `Depends on:` line has merged".
    So a plan can make a milestone wait for an open item only through another
    milestone that holds the work of that item, as Milestones 4.1 and 4.2 do.
  - Round 2 of the review of 2026-12-02 found this as finding 202. Its direct
    fix changed the plan. The receiver keeps its own exchange types, as the
    upload exchange does, so the exchange pages and the shared fixture are the
    only shared contract. The step that adds the fixture moved ahead of both
    milestones. The plan lists each open item with the milestones that it
    changes, and no work that they affect starts before the answers.
- **Problem:** No rule keeps the milestones, decisions, and findings of a later
  pull request out of the dependencies of an earlier one. So the first pull
  request of such a plan can wait for answers that only the second needs. A
  `Depends on:` line can also name only milestones, so a milestone can start
  before an open answer that changes its work.
- **Impact if no action:** In each plan that spans more than one pull request,
  the first pull request can wait for the work and the answers of a later one,
  until a review finds the mixed dependencies. In every plan, a milestone can
  start on a contract that an open answer then changes, so its work must be
  done again.
- **Root question:** How does a plan make each milestone and each pull request
  wait for exactly the work and the answers that it needs?
- **Options:**
  - **A.** Change nothing. A review finds mixed dependencies when the first
    pull request is due. Cost: the first pull request waits until then.
    Effort: Small.
  - **B.** Add a rule for plans that span more than one pull request, in
    `skills/plans/SKILL.md`, the plan template, and `finish-work`:
    - Each pull request gets its own verification milestone, which depends
      only on the milestones of that pull request.
    - A TODO or a decision that only a later pull request needs never sits in
      a milestone that an earlier one depends on.
    - Only the decisions and the findings of the milestones of an earlier pull
      request hold that pull request.
    - The change goes through the `writing-skills` skill. Effort: Medium.
  - **C.** One plan for each pull request: a plan whose work needs more than
    one pull request splits into one plan file for each, with links between
    them. Cost: more links to keep, and the later plan must hold the decisions
    that the first leaves open. Effort: Medium.
  - **D.** Let a `Depends on:` line name an open item whose answer changes the
    work of the milestone. This is option F of finding 202 of round 2.
    - Change the rule of the `Depends on:` line in `skills/plans/SKILL.md`,
      "Milestones", and the plan template.
    - Change the start rule of `skills/delegating/SKILL.md`, "Workspaces
      across machines", so that a milestone also waits until the user answers
      each open item on that line.
    - It changes the same skill sections as B, so one skills branch can carry
      both. Cost: each plan must name its open items in the dependency lines.
      Effort: Medium.
  - **E.** B and D in one skills branch. Each pull request then waits only
    for its own milestones and answers, and each milestone waits for each
    open answer that changes its work. Cost: the costs of B and D, in one
    review of the same skill sections. Effort: Medium.
- **Left out:**
  - A plan lint that flags ticked TODOs in a milestone whose dependency is
    still open, because B prevents the class by structure, and a new lint
    needs the user.
  - A plan limited to its first pull request, with the rest in a follow-up
    item, as commit `9d79ecad1` (2026-11-30) did for the app move to Pages.
    C is better on every point, because such an item holds a whole design with
    no checklist, and it must become a plan again.
- **Wider fix:** E. Its part B prevents the class in every plan that spans
  more than one pull request, and it keeps one plan for one change. Its part
  D prevents a milestone from starting before an open answer that changes
  it, in every plan.
- **Previous examples:**
  - Commit `7b4354da7` (2026-10-29) landed the built packages plan in two pull
    requests. It added Milestone 2.1 with the gate, review, and pull request
    TODOs of the first one, so that it held only the milestones that depended
    on no open decision.
  - Commit `a9d4a58b2` of 2026-12-02 in `plans/remote-render-cache.md`, above.
  - Finding 202 of round 2 of 2026-12-02 in the same plan: Milestones 5 and 6
    could start with code that one built and the other needed, and before six
    open answers that change them, as **Background** says.
- **Related:**
  - `plans/follow-ups/follow-up-status-line-step.md`,
    `plans/follow-ups/partial-fix-narrows-item.md`, and
    `plans/follow-ups/follow-up-pointer-form.md`: the other rules for the
    shared skills from the same review. One skills branch can carry them
    together.
  - `plans/follow-ups/follow-up-list-approval-state.md`: the same file,
    `skills/plans/SKILL.md`. Its **Location** names lines 164-171 of that file
    at the skills commit `53aad7c`, and B here changes the sections
    "Milestones" and "Completion boundary". One skills branch can carry both
    changes.
  - `plans/follow-ups/delegate-commits-build.md`: the same file,
    `skills/delegating/SKILL.md`, which D changes in another section. One
    skills branch can carry both changes.
- **Recommendation:** E. It keeps one plan for one change with the boundary
  between the pull requests in its dependency lines, and it lets those lines
  name each open answer that changes a milestone. Until round 2 the
  recommendation was B alone.
- **Action:** ask the user, because E changes the shared skills of every
  repository that uses them.
