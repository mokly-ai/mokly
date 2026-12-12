# Follow-up effort grades differ from their options

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-21, from `calummoore/mokly-cheaper-sidecar-describe-dlz0`,
  review round 1: the wider fix of finding 1 and a problem outside the review
  scope.
- **Location:** `plans/follow-ups/`, the 14 open items listed below, and
  `skills/plans/templates/follow-up.md` line 3 in the `Firna-AI/skills`
  repository.
- **Reason:** No branch waits for the fix, and the rule that would prevent the mismatch lives in the shared skills repository, which every repository that uses the skills follows, so the user decides.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one Markdown file under `plans/follow-ups/` that
    records work for after a merge.
  - **Priority score:** the 0 to 10 score that `scripts/follow-ups.sh` of the
    shared `plans` skill computes from the grades on the first line of an
    item. Effort gives Small 2, Medium 1, and Large 0 points.
- **Background:**
  - The `decisions-and-findings` skill says that the effort of an item is the
    grade of its recommended option.
  - The follow-up template asks for an **Effort** grade on the first line, but
    it does not say that this grade is the grade of the recommended option.
  - `follow-ups.sh` reads only the first-line grade.
  - On 2026-11-21 a scan of `main` at 27ffad4b2 compared the first-line
    **Effort** of each item with the effort of the option that its
    **Recommendation** names. 16 items differ:
    - `blobless-base-read-extra-listing.md`: first line Medium, option B Small.
    - `build-sigterm-exit-delay.md`: Medium, option A Small.
    - `embedded-document-closures.md`: Medium, option C Large. The
      index 11 branch corrected the grade on 2026-12-01. Main confirmed
      Large on 2026-12-02 while updating the static embed rules.
    - `mac-buttons-follow-measured-bar.md`: Large, option A Small.
    - `macos-serve-signal-test-cache-warning.md`: Small, option B Medium.
      Resolved on 2026-11-22: that item now recommends option A, which is
      Small. On 2026-11-25 the flaky-test branch deleted the item, because
      it fixed that flake.
    - `marked-metadata-owner-timing.md`: Medium, option A Small.
    - `marked-sibling-file-candidates.md`: Medium, option C Large.
    - `node-24-crash-workaround.md`: Medium, option A Small.
    - `private-catalogues-lose-changes-and-blocked-cookie-access.md`: Large,
      option A Medium. Resolved on 2026-12-10: the item now grades its effort
      Medium, the grade of option A.
    - `public-links-require-sign-in.md`: Large, option B Small.
    - `rust-test-assertions-in-branches.md`: Large, option A Small.
    - `serve-head-generation-preload.md`: Medium, option A Small.
    - `serve-postcompile-import-proof-cost.md`: Medium, option A Small.
    - `serve-watch-candidate-plan-cost.md`: Medium, option A Small.
    - `stylesheet-cache-across-restarts.md`: Large, option B Medium.
    - `testbox-trusted-rust-cache.md`: Medium, option A Small.
  - Some of these first-line grades can be the grade of the whole job on
    purpose. Read each item before you change it.
- **Problem:** The first-line effort of these items is not the grade of their
  recommended option, so their priority scores are wrong.
- **Impact if no action:** `follow-ups.sh` orders these items wrongly, and new
  items repeat the mismatch, because the template does not state the rule.
- **Root question:** How does the priority score of each item use the effort
  of the option that the item recommends?
- **Options:**
  - **A.** Correct the first-line grade of the 14 open items in this
    repository. It does not prevent new cases. Effort: Small.
  - **B.** Do A, and state the rule in the template placeholder of the shared
    `plans` skill: the first-line effort is the grade of the recommended
    option. Effort: Small.
  - **C.** Do A, and let `follow-ups.sh` read the effort of the option that
    **Recommendation** names when the item has options, so that the score
    cannot drift from it. When the **Recommendation** names no lettered option
    with an effort grade, the script uses the default grade and marks the
    score with "?". On 2026-11-22,
    `plans/follow-ups/serve-edit-background-pass-split.md` recommended two
    cuts with no grade outside its options. Effort: Medium.
- **Left out:** A lint in this repository that compares the two grades,
  because C removes the case and a structural fix ranks above a detection fix.
- **Wider fix:** C. It removes the duplicate grade from the score.
- **Previous examples:** The 16 items above. The first round of the review of
  `calummoore/mokly-cheaper-sidecar-describe-dlz0` found the same mismatch in
  `plans/follow-ups/prepare-only-describe.md`, and that branch fixed it. On
  2026-12-09 round 2 of the review of the branch
  `calummoore/element-inspection-answers-of-2026-12-08-pzhv`, pull request
  #787, found the same mismatch in
  `plans/follow-ups/workspace-highlight-cleared-by-late-host-highlight.md`: a
  fix of an item check changed its recommendation from option A, Small, to
  option B, Medium, and left Small on its first line, so `scripts/follow-ups.sh`
  scored it one point high. Its finding 88 set the first line to Medium.
- **Related:**
  - [item-check-skips-layout-rules.md](./item-check-skips-layout-rules.md): the same class, an item slot that breaks a rule of the layout. Both wait for the user, who can answer them together.
  - `plans/follow-ups/follow-up-code-lists-go-stale.md`: another rule for the
    shared `plans` skill from the same review. The two can change the skill in
    one pull request.
  - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md): the same file. Its option B changes the **Reason** and **Action** placeholders of `skills/plans/templates/follow-up.md`, whose grade line option B here changes.
  - [plan-template-lacks-status-line-slot.md](./plan-template-lacks-status-line-slot.md):
    another change to the shared `plans` skill: a status-line slot in the
    plan template. One skills pull request can carry both.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    the same code, the template `templates/follow-up.md` of the shared `plans`
    skill. B here states the rule of the effort grade on its first line.
    Option D there changes its **Location** slot, which asks for "Each file
    path and line". One pull request to the skills repository can carry both
    changes. Neither item waits for the other.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same template. Its option C adds fields to the placeholders of
    `skills/plans/templates/follow-up.md`, where B here states the rule of the
    effort grade. One pull request to the skills repository can carry both
    changes. Neither item waits for the other.
  - [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md):
    the same code. Its option B changes how `follow-ups.sh` scores the
    likelihood of an item, and C here changes how it scores the effort. One
    change of the script can carry both. Neither item waits for the other.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    the same code. Its option B adds a report mode to `follow-ups.sh`, whose
    score C here changes. On 2026-12-05 Cal chose option C of that item,
    which changes no script. Neither item waits for the other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): a weak link, the
    same template at other placeholders. Its option B gives the **Terms** slot
    the cap of five. One pull request to the skills repository can carry both.
    Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class, mismatches between the effort grade and the recommended
    option. That item adds two reverse links here.
  - [item-check-skips-fix-scale-and-order-rules.md](./item-check-skips-fix-scale-and-order-rules.md):
    the same class, a wrong grade on the first line, and the same template and
    script. Its option C changes the **Action** placeholder of the template,
    and B here states the effort rule in another placeholder. Its option D
    reads the option grades in `follow-ups.sh`, as C here does. One pull
    request to the skills repository can carry both. Neither item waits for
    the other.
  - [option-order-conflicts-with-added-letters.md](./option-order-conflicts-with-added-letters.md):
    the same template and the same option grades. Its options B, D and E put
    the order rule in the **Options** placeholder of the template, beside the
    placeholder where B here states the effort rule. One pull request to the
    skills repository can carry both. Neither item waits for the other.
  - [one-way-related-links-recur.md](./one-way-related-links-recur.md) and [added-waits-keep-stale-outcomes.md](./added-waits-keep-stale-outcomes.md): a weak link, the same script. Options E and F of the first and option C of the second change `scripts/follow-ups.sh`, which option C here changes too. One pull request to the skills repository can carry them. Neither item waits for the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md):
    the same template. Its option B changes the **Location** slot, and B
    here states the rule of the effort grade on the first line. One pull
    request to the skills repository can carry both changes. Neither item
    waits for the other.
  - [closed-experiment-record-kind.md](./closed-experiment-record-kind.md):
    a weak link, the same template. Its option A adds a kind to
    `skills/plans/templates/follow-up.md`, and B here changes a placeholder
    of it. One pull request to the skills repository can carry both. Neither
    item waits for the other.
- **Recommendation:** B. It fixes the 14 open items and prevents new cases
  with one sentence. C best protects the scores, but it changes a shared
  script.
- **Action:** decide after merge, because B and C change the shared skills of every
  repository that uses them.
