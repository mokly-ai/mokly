# Eight end fields and two back links are missing

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the checks of findings 17 and 19 in round 4 of
  the review of the branch `calummoore/conductive-captures-at-full-cpu-75ve`,
  the docs-only pull request #669.
- **Location:**
  - Items that a status line links, with no **Done when** slot, and each
    status line that links them:
    - `plans/follow-ups/dependency-security-wrangler-claim.md`:
      `docs/protocol/dependency-maintenance-choices.md:3`.
    - `plans/follow-ups/fallback-keys-checkout-folder.md`:
      `docs/protocol/mokly-shell-delivery.md:3`.
    - `plans/follow-ups/host-content-cleanup-errors.md`:
      `docs/protocol/mokly-viewer-markers.md:3`,
      `docs/protocol/mokly-viewer-selection.md:3`,
      `docs/protocol/mokly-viewer.md:3`, `packages/viewer/README.md:26`, and
      `packages/viewer/src/shell/README.md:3`.
    - `plans/follow-ups/macos-stop-mid-walk-orphans.md`:
      `docs/protocol/mokly-base-install-processes.md:3` and
      `docs/protocol/mokly-runtime.md:3`.
    - `plans/follow-ups/related-docs-viewer-compatibility.md`:
      `docs/protocol/mokly-documents.md:3`.
    - `plans/follow-ups/scripts-mode-remaining-copies.md`:
      `docs/protocol/mokly-publication.md:3`.
    - `plans/follow-ups/select-option-builder.md`:
      `docs/protocol/mokly-component-controls.md:3` and
      `docs/protocol/mokly-component-props.md:3`.
    - `plans/follow-ups/viewer-clock-lint.md`:
      `docs/protocol/ci-test-timing.md:3`.
  - One-way **Related** link:
    `plans/follow-ups/basic-stylesheet-chain.md` links
    `plans/follow-ups/postcss-request-order-varies.md`, which does not link
    back.
- **Reason:** The texts predate the pull request that found them, and its
  review keeps such problems for a separate branch.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Status line:** the line under the title of a protocol page, a README,
    or an architecture page that names unfinished behaviour and links the
    follow-up item that owns it.
  - **Done when:** the slot of a follow-up item that names the result that
    ends the item, and each page whose status line the item ends.
- **Background:**
  - The follow-up template of the `plans` skill asks for a **Done when** slot
    after **Action** when a status line links an item. None of the eight
    items in **Location** has the slot.
  - The rules of the `plans` skill give each of two linked items a
    **Related** line that names the other.
  - The commit that closes an item already searches `docs/` and every
    README for links to it, so a closed item does not leave a broken link.
    But without **Done when**, the item does not say which status line its
    work ends.
  - The fresh item checks of the pull request above missed the same two
    kinds of gap in items that they checked, so a check by hand does not
    stop this class.
- **Problem:** Eight items that status lines link have no end condition, and
  two **Related** links have no back link.
- **Impact if no action:** A branch that ends one of the eight items has to
  find its status lines without help. A reader of one side of a one-way link
  does not learn about the other item.
- **Root question:** How do these items get the end conditions and the back
  links that the follow-up rules require?
- **Options:**
  - **A.** Add a **Done when** slot to each of the eight items, with the
    status lines that **Location** names, and add the two back links.
    Effort: Small.
  - **B.** A, plus a report of `skills/plans/scripts/follow-ups.sh` in the
    shared skills repository `Firna-AI/skills`, with its test
    `tests/follow_ups_test.sh`. The report lists each item that a status
    line links with no **Done when**. Effort: Medium.
    - The report of one-way **Related** links was part of B until
      2026-12-09. It is now option F of
      [one-way-related-links-recur.md](./one-way-related-links-recur.md),
      which holds the options for links with no reverse side, so that the
      report outlives this item.
- **Left out:**
  - Change nothing, because the gaps stay.
  - A test in this repository, because the `testing` skill gives plans no
    test beyond the link check.
  - The two options are the direct fix and its detection fix. No structural
    fix stops an author from leaving out a slot or a link.
- **Wider fix:** B for the missing **Done when** slots, and option F of
  `one-way-related-links-recur.md` for the one-way links. Both are
  blocked, because a report that lists defects is a check that only the
  user can approve. Option F there waits for the user in its own item. The
  branch that applies A here deletes this item, and B with it. The `plans`
  skill gives a blocked wider fix of a fixed finding its own item with the
  kind Needs decision. So that branch records the report of B in a new
  item before it deletes this one.
- **Previous examples:**
  - `plans/follow-ups/follow-up-text-errors-2026-11-26.md`,
    `plans/follow-ups/follow-up-text-errors-2026-11-22.md`, and
    `plans/follow-ups/follow-up-text-errors-2026-12-01.md` hold earlier sets
    of errors in follow-up items.
  - `plans/follow-ups/experiment-records-related-lines.md` records missing
    **Related** lines in older experiment records.
  - On 2026-12-09 the review of the branch
    `calummoore/smaller-json-final-review-fixes-3eob` found four more one-way
    links. **Previous examples** of `one-way-related-links-recur.md` records
    them with the report of option F there.
- **Related:**
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    a shared wider fix. Its option B adds a report to the same script, so one
    decision can cover the report of option B here.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same cause. Its options change the item check, which missed the gaps
    of this item in the pull request above.
  - [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md):
    a weak link, the same script. Its option B changes the score of
    `follow-ups.sh`, and option B here adds a report to it. Neither item
    waits for the other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same class.
    Its options add upkeep rules to the shared `plans` skill, so that fewer
    items need such a fix by hand. Neither item waits for the other.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md): the
    same class. Its options B and C add rules that keep the fields, the
    **Related** links, and the status lines of an item true when a change adds
    facts to it. Neither item waits for the other.
  - [one-way-related-links-recur.md](./one-way-related-links-recur.md): the
    same class. Its option F is the report of one-way links that was part of
    option B here until 2026-12-09. Neither item waits for the other.
  - [detail-position-error-not-exported.md](./detail-position-error-not-exported.md): a weak link, the same page at other lines. The **Location** here names the status line at `docs/protocol/mokly-viewer.md:3`, which links `host-content-cleanup-errors.md`. Option A of that item adds the name `DetailPositionError` to that page. No option here edits the page, so no option here takes its free lines below the 250-line cap. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class, and that item removes three done entries here and corrects
    the counts of the title and the **Problem**.
  - [item-check-skips-fix-scale-and-order-rules.md](./item-check-skips-fix-scale-and-order-rules.md):
    a weak link, the same script. Its option D adds two warnings to
    `follow-ups.sh` and its test `tests/follow_ups_test.sh`, and option B here
    adds a report to them. One pull request to the skills repository can carry
    both. Neither item waits for the other.
  - [related-links-lack-return-entries.md](./related-links-lack-return-entries.md): the same fix. Option A here adds the return entry of one one-way link, the link of the basic stylesheet chain item that **Location** names, and that item pairs every one-way link by hand. Neither item waits for the other.
- **Recommendation:** A. It fixes each named gap without the user, and the
  **Wider fix** gives the item where each blocked report waits for the user.
- **Action:** fix after merge, apply A, because A edits only older item
  texts outside the diffs of the branches that found the gaps, and changes
  no rule that the user chose.
