# Experiment records use an unlisted item kind

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-22, from review round 1 of branch
  `calummoore/mokly-edit-bundle-path-kv2o`, which listed it outside the scope.
- **Location:** `plans/follow-ups/serve-head-generation-preload.md:4`,
  `plans/follow-ups/serve-postcompile-import-proof-cost.md:4`,
  `plans/follow-ups/serve-watch-candidate-plan-cost.md:4`,
  `plans/follow-ups/serve-edit-bundle-split.md:4`, and
  `plans/follow-ups/light-sidecar-entry.md:4`: the **Kind** line of each
  record.
- **Reason:** No branch waits for the fix, and the list of kinds is in the shared `plans` skill, outside this repository, where the choice has real trade-offs.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Experiment record:** a follow-up item that keeps the measurements and
    the rejected options of a bounded speed experiment that stopped, so that
    later work does not repeat them. Its **Action** says "No action".
- **Background:**
  - The follow-up template of the shared `plans` skill, in
    `templates/follow-up.md`, lists four kinds: Fix after merge, Needs
    decision, Outside the scope, and Post-merge task.
  - The five items under **Location** use the kind "Closed experiment
    record". Three came from the bounded Serve edit experiments of
    2026-11-21. The fourth, the split of the warm Serve edit bundle, follows
    them. The fifth, the light sidecar entry, came on 2026-11-22.
  - The answer applies to each follow-up item whose **Kind** line says
    "Closed experiment record", also to a record that a later branch adds.
    `grep -l '^- \*\*Kind:\*\* Closed experiment record' plans/follow-ups/*.md`
    lists them. On 2026-11-22 it listed the five records under **Location**.
  - `scripts/follow-ups.sh` of the `plans` skill lists these records as open
    items, with priority scores from 2 to 5 out of 10 on 2026-12-09. On
    2026-11-22 it counted 481 open items, these records included.
  - Their measurements and rejected options are useful history for a later
    speed change.
- **Problem:** The records use a kind that the template does not define, and
  the open item count includes work that nobody plans to do.
- **Impact if no action:** Each new experiment record copies the unlisted
  kind, and the open item count and the priority list keep records that ask
  for no action.
- **Root question:** Where do the closed records of speed experiments live,
  so that they keep their facts and do not count as open work?
- **Options:**
  - **A.** Add the kind "Closed experiment record" to the template and to the
    `follow-ups.sh` script of the shared `plans` skill, and make the script
    leave that kind out of the open count. Effort: Small.
  - **B.** Move the records to one page under `docs/`, such as a
    performance experiments page, and delete the items. Effort: Small.
  - **C.** Give each record a listed kind, Outside the scope, and keep its
    text. The open count keeps them. Effort: Small.
- **Left out:** Delete the records. Their measurements and rejected options
  would leave the repository, and a later change could repeat them.
- **Wider fix:** A. One listed kind keeps every later record correct.
- **Previous examples:** none outside these records.
- **Related:**
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    a weak link, the same template. Its option C adds fields to the
    placeholders of `skills/plans/templates/follow-up.md`, where option A here
    adds a kind. One pull request to the skills repository can carry both
    changes. Neither item waits for the other.
  - [item-check-skips-layout-rules.md](./item-check-skips-layout-rules.md): a weak link. Its option C extends `follow-ups.sh` to mark items that break a rule of the item layout, and this item also changes that script. Neither answer depends on the other.
  - [item-check-skips-fix-scale-and-order-rules.md](./item-check-skips-fix-scale-and-order-rules.md):
    a weak link, the same template and the same script. Its option C changes
    the **Action** placeholder of `skills/plans/templates/follow-up.md`, where
    option A here adds a kind. Its option D adds two warnings to
    `follow-ups.sh`, whose open count option A here changes. One pull request
    to the skills repository can carry both. Neither item waits for the other.
  - [option-order-conflicts-with-added-letters.md](./option-order-conflicts-with-added-letters.md):
    a weak link, the same template. Its options B, D and E change the
    **Options** placeholder of `skills/plans/templates/follow-up.md`, where
    option A here adds a kind. One pull request to the skills repository can
    carry both. Neither item waits for the other.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    the same template, whose option D changes its **Location** slot, so the
    same pull request to the skills repository can carry it too.
  - [merge-trusts-stored-item-outcomes.md](./merge-trusts-stored-item-outcomes.md), [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md) and [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md): weak links, the same template. Each of their B options changes other slots or placeholders of `skills/plans/templates/follow-up.md`, where option A here adds a kind. One pull request to the skills repository can carry them all. Neither side waits for the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md):
    the same template, whose **Location** slot its option B changes, so the
    same pull request to the skills repository can carry it too.
  - [added-waits-keep-stale-outcomes.md](./added-waits-keep-stale-outcomes.md): a weak link, the same template and script. Its option C adds a **Waits for** slot to `templates/follow-up.md` and `scripts/follow-ups.sh`, where A here adds a kind. One pull request to the skills repository can carry both. Neither item waits for the other.
  - [follow-up-list-approval-state.md](./follow-up-list-approval-state.md): the same field and the same script. Its options C and D change or replace the **Kind** field of the template, and its listing helper `scripts/follow-ups.sh` prints the kind. Option A here adds a value of that field and changes the open count of that script. The change that lands second keeps the value of the other. Neither item waits for the other.
  - [follow-up-template-workspace-rule.md](./follow-up-template-workspace-rule.md) and [follow-up-effort-grade-mismatch.md](./follow-up-effort-grade-mismatch.md): weak links, the same template. Their B options change other placeholders of `skills/plans/templates/follow-up.md`, where option A here adds a kind. One pull request to the skills repository can carry them all. Neither side waits for the other.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md): a weak link, the same script. Its option C adds a report mode to `scripts/follow-ups.sh`, whose open count option A here changes. Neither item waits for the other.
- **Recommendation:** A. It keeps the records where speed work looks first,
  and it stops them from counting as open work.
- **Action:** decide after merge, because option A changes the shared `plans`
  skill, outside this repository, and options A and B differ in where the
  records live, with no option clearly best.
