# Follow-up template omits the workspace rule

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-22, from round 5 of the review of the branch
  `calummoore/mokly-edit-background-render-olos`: the wider fix of finding 19.
- **Location:** `skills/plans/templates/follow-up.md`, the placeholder of the
  body and of the **Reason**, in the `Firna-AI/skills` repository.
- **Reason:** The fix changes the shared `plans` skill, which every repository
  that uses the skills reads, so the user decides.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one Markdown file under `plans/follow-ups/` that holds
    every fact of work that waits until after a merge.
- **Background:**
  - "Writing an item" in `references/follow-up-items.md` of the `plans` skill
    says that an item does not depend on a chat or another workspace, and
    that its body uses no number that only another document explains.
  - The placeholder of the body in `templates/follow-up.md` lists a plan, a
    review report, a findings file, `.context/`, a pull request, and a link,
    but not a chat or another workspace. Writers fill the template field by
    field.
  - On 2026-11-22 a new item of the branch
    `calummoore/mokly-edit-background-render-olos`,
    `plans/follow-ups/core-rss-retained-free-pages.md`, waited for "workspace
    243" in its **Reason** and its **Action**. The review of that branch found
    it, and the branch replaced the number with the dated choice and the
    branch name.
- **Problem:** The template does not state a rule that the skill states, at
  the field where writers break it.
- **Impact if no action:** New items keep depending on workspaces that a
  reader with only the repository cannot find.
- **Root question:** How does the template stop an item from depending on a
  chat or another workspace?
- **Options:**
  - **A.** Change nothing. Each review finds the dependency. Effort: Small.
  - **B.** Add "a chat, or another workspace" to the body placeholder of the
    template, and say in the **Reason** placeholder that the fact must be in
    the repository or in the item. Effort: Small.
- **Left out:** A check over item text, because the `testing` skill says
  plans never get a test apart from the link check.
- **Wider fix:** B.
- **Previous examples:** `plans/follow-ups/prepare-only-describe.md` and
  `plans/follow-ups/light-sidecar-entry.md` name workspace numbers in their
  bodies.
- **Related:**
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md):
    another rule for the shared `plans` skill from the same reviews. Its open
    choice concerns the status lines that link follow-up items. The two can
    change the skill in one pull request, and neither item waits for the
    other.
  - [follow-up-items-cite-conditions-by-number.md](./follow-up-items-cite-conditions-by-number.md):
    the same kind of fix, the reason of an item in plain words. That item
    needs no skill change, because the item layout already says it.
  - [plan-template-lacks-status-line-slot.md](./plan-template-lacks-status-line-slot.md):
    another change to the shared `plans` skill: a status-line slot in the
    plan template. One skills pull request can carry both.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    the same code, the template `templates/follow-up.md` of the shared `plans`
    skill. B here changes the placeholders of the body and of the
    **Reason**. Option D there changes the **Location** slot, which asks for
    "Each file path and line". One pull request to the skills repository can
    carry both changes. Neither item waits for the other.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same template, `skills/plans/templates/follow-up.md`. Its option C
    adds fields to the placeholders that B here edits, so one pull request
    can change both.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    a weak link, the same template text. Its option C, which Cal chose on
    2026-12-05, changes the sentence of the body placeholder about a link,
    which B here also edits. One pull request to the skills repository can
    carry both changes. Neither item waits for the other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): a weak link, the
    same template at other placeholders. Its option B gives the **Terms** slot
    the cap of five and adds a **Done when** rule. One pull request to the
    skills repository can carry both. Neither item waits for the other.
  - [item-check-skips-fix-scale-and-order-rules.md](./item-check-skips-fix-scale-and-order-rules.md):
    a weak link, the same template at other placeholders. Its option C
    changes the **Action** placeholder of the template, and B here changes the
    body and **Reason** placeholders. One pull request to the skills
    repository can carry both. Neither item waits for the other.
  - [option-order-conflicts-with-added-letters.md](./option-order-conflicts-with-added-letters.md):
    a weak link, the same template at other placeholders. Its options B, D and
    E change the **Options** placeholder of the template, and B here changes
    the body and **Reason** placeholders. One pull request to the skills
    repository can carry both. Neither item waits for the other.
  - [item-check-skips-layout-rules.md](./item-check-skips-layout-rules.md): the same template of the `plans` skill. That item asks which step of the shared skills catches an item that breaks a rule of the item layout. Neither answer depends on the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md):
    the same template. Its option B changes the **Location** slot, and B
    here changes the body and **Reason** placeholders. One pull request to
    the skills repository can carry both changes. Neither item waits for the
    other.
  - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md):
    the same placeholder. Its option B limits the **Reason** of the template
    to one sentence of 25 words or fewer, and B here also changes the
    **Reason** placeholder. One pull request to the skills repository can
    carry both changes. Neither item waits for the other.
  - [closed-experiment-record-kind.md](./closed-experiment-record-kind.md):
    a weak link, the same template. Its option A adds a kind to
    `skills/plans/templates/follow-up.md`, and B here changes the body
    placeholder. One pull request to the skills repository can carry both.
    Neither item waits for the other.
  - `plans/follow-ups/plan-todos-rely-on-ignored-context-files.md`: a weak link, the same class for plans. An open plan TODO relied on a `.context/` file, which goes with its workspace.
- **Recommendation:** B. One phrase makes the template match the rule.
- **Action:** decide after merge, because B changes the template of the shared
  `plans` skill, the user's rules for every repository.
