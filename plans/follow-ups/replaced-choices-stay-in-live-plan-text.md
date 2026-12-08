# Replaced choices stay in live plan text

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-08, from the branch `calummoore/agents-panel-m45-github-token-for-each-4bq8`, review round 1 of Milestone 45, the blocked wider fix E of finding 1755.
- **Location:** `skills/plans/references/follow-up-items.md` in the shared skills repository `Firna-AI/skills`, its section "Keeping an item current", which starts at line 160 at commit `31c74da` of that repository. The section "Live and history" of `skills/plans/SKILL.md` in the same repository defines the live content of a plan.
- **Reason:** The fix is a new rule in the shared `plans` skill, and Cal's standing rule of 2026-12-08 says that each change of the shared skills needs his answer.

- **Terms:**
  - **Cal:** the maintainer of Mokly, who answers the decisions of the project.
  - **Live content:** the part of an active plan that is not history. In an active plan, only completed milestones and checked TODOs are history, so the summary, the design and the open milestones are live.
  - **Design call:** a choice that an agent makes and records in the plan, with its reason and its date. The user can reverse it.
- **Background:**
  - Agents read the whole active plan before each milestone, so they act on each live passage.
  - "Keeping an item current" says that a change that replaces a decision, or edits a protocol section, also updates each follow-up item that names that decision or section. It finds these items by a search for the subject and the old choice of the decision. The rule covers follow-up items only.
  - The section "Removals and renames" of the shared `git-commit` skill says that a change that removes or renames a thing searches `docs/`, `plans/` and every `README.md` for its name. That search needs a removed name.
  - No rule asks a change that replaces a decision or a design call to search the live content of the plan by the subject and the old choice.
- **Problem:** On 2026-12-08, Cal chose that each turn gets a GitHub token of its own, scoped to the repository of the branch, and that the member's user token never enters a sandbox. The branch that built it rewrote one design call with a dated note, but its review found five live passages that still stated the old choice. None of them held a removed name.
  - A design item of `plans/agents-panel.md` said that in a turn, `git` and `gh` "get the turn starter's GitHub App user token".
  - A design item said that a turn "whose token names the older grant" gets no GitHub token. On that branch, the turn token names no grant, and the turn's row names it.
  - The plan summary said that the sandbox holds "`gh` with the member's GitHub token".
  - The contract-owner line of the plan named "the member's GitHub token in a sandbox".
  - `plans/follow-ups/unopenable-github-grant-reads-as-usable.md` said "The turn issuer names that grant in the turn token".

  The same branch fixed all five before its merge.

- **Impact if no action:** After a later replaced decision or design call, an implementor can act on a live plan passage that still states the old choice, such as a user token in the sandbox. Each review must then find these passages by hand.
- **Root question:** How does a change that replaces a decision or a design call find each live passage that still states the old choice?
- **Options:**
  - **A.** Extend "Keeping an item current" in the shared `plans` skill to the live content of the plan: a change that replaces a decision or a design call also updates each live passage that states the old choice. The search uses the subject and the old choice, not only removed names. Cost: one more search in each change that replaces a choice. Effort: Small.
  - **B.** Change nothing. Each review finds the stale passages by hand, as the review of the branch that added this item did. Effort: Small.
  - **C.** Extend the section "Removals and renames" of the shared `git-commit` skill: a change that replaces a decision or a design call also searches `docs/`, `plans/` and every `README.md` by the subject and the old choice. Cost: it changes a second skill, and the `documentation` skill already keeps docs and READMEs aligned with the code. Effort: Small.
  - **D.** Add a rule to the shared `plans` skill: a live plan passage links the protocol section that holds a requirement and does not repeat it. A replaced decision then changes one protocol section, and the plan follows. Cost: the plan reads differently from its own design, which repeats requirements, and a design call that no protocol section holds still needs the search of A. Effort: Small.
- **Left out:**
  - A check over plan text. The `testing` skill says that plans get no test apart from the link check, and such a check would be a new gate, which only the user can add.
  - A rule in the repository `AGENTS.md` in place of the shared skill. The class is not specific to this repository, and the `agents-md` skill sends a general rule to the shared skills, so it waits for Cal like A.
- **Wider fix:** A. It bases the search on the subject of the replaced choice, so it also finds passages that hold no removed name.
- **Previous examples:** The five passages above, fixed on 2026-12-08 in the branch that added this item. No earlier case was found.
- **Related:**
  - `plans/follow-ups/item-fields-after-added-facts.md`: another change to "Keeping an item current" in the shared `plans` skill. One pull request to the skills repository can carry both.
  - `plans/follow-ups/follow-up-code-lists-go-stale.md`: another change to the same section, for lists of code places. One pull request can carry both.
  - `plans/follow-ups/follow-up-copies-of-changed-protocol-sections.md`: another change to the same section, for items that copy a changed protocol section. One pull request can carry both.
  - `plans/follow-ups/follow-up-protocol-pointers-by-section.md`: the same section. Its option D adds a rule to "Keeping an item current". One pull request can carry both.
  - `plans/follow-ups/follow-up-checks-miss-claim-conditions.md`: a weak link, the same page. It changes other sections of `skills/plans/references/follow-up-items.md`.
  - `plans/follow-ups/follow-up-reason-action-sentence-rule.md`: a weak link, the same page. It changes another section of `skills/plans/references/follow-up-items.md`.
- **Recommendation:** A. It extends a search that the section already gives for follow-up items to the live plan, where agents read every passage.
- **Action:** ask the user, because A changes the shared skills, and Cal's standing rule of 2026-12-08 gives each change of the shared skills to him.
