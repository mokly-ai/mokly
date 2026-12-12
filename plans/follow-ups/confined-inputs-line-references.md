# Confined-inputs item cites moved PostCSS lines

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-22, from round 4 of the review of the branch
  `calummoore/mokly-earlier-postcss-start-bdhv`, which listed it outside
  its scope. Updated on 2026-12-02 on the branch
  `calummoore/element-inspection-answered-follow-ups-b9o4`: **Related**
  names the item of the folder evidence pointers and the item of the merge
  step.
- **Location:** `plans/follow-ups/confined-postcss-inputs.md:7` and line 30.
- **Reason:** The stale references are in another follow-up item, outside the
  diff that found them, so a separate change corrects them.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Read evidence:** the files and byte ranges that PostCSS code read
    through observed Node APIs. Its coverage is always `incomplete`.
- **Background:**
  - `plans/follow-ups/confined-postcss-inputs.md` cites
    `docs/protocol/mokly-sidecar-postcss.md:75-98` twice: in its **Location**
    and in its **Background**, where it says that those lines state the
    result on read evidence.
  - Later changes to the PostCSS page moved its sections. Its "Prepared
    Contexts" rules moved to
    `docs/protocol/mokly-sidecar-postcss-preparation.md`, and lines 75 to 98
    of the PostCSS page now hold only a part of "Read Evidence".
  - The read evidence rules now sit under "Read Evidence" and "Incomplete
    Coverage" of the same page.
- **Problem:** The item points a reader to the wrong rules.
- **Impact if no action:** A reader who opens the cited lines finds only a
  part of the read evidence rules, without the coverage decision of
  "Incomplete Coverage" that the item depends on.
- **Root question:** How does the item point to the read evidence rules in a
  way that survives later edits of the page?
- **Options:**
  - **A.** Update the two line ranges to the current lines of "Read Evidence"
    and "Incomplete Coverage". Effort: Small.
  - **B.** Replace the line ranges with links to the two section anchors,
    `#read-evidence` and `#incomplete-coverage`. Effort: Small.
- **Left out:** Change nothing: it fails the goal, because the references stay
  wrong.
- **Wider fix:** B. A section link survives edits that move lines.
- **Previous examples:** The deleted item
  [`capacity-item-discovery-trigger.md`](https://github.com/mokly-ai/mokly/blob/8aab29acb1ddc757ee9dc4baf842486d675516d2/plans/follow-ups/capacity-item-discovery-trigger.md?plain=1)
  recorded a copied rule that drifted in
  `plans/follow-ups/capacity-reading-sampling-cost.md`. Since 2026-12-01,
  `capacity-reading-sampling-cost.md` copies the four discovery triggers of
  "Sampling And Recycling" in `docs/protocol/mokly-sidecar-memory.md`. It
  links that section beside the copy.
- **Related:**
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    a shared wider fix. That item asks the user for a rule of the shared
    skills. Under it, an item points to each protocol rule with a section link
    and the opening words of the rule. B here gives that form to the two
    references of one item. Neither item waits for the other.
  - [vite-items-stale-facts.md](./vite-items-stale-facts.md) and
    [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md):
    the same class, moved protocol pointers in other items. Their option C
    gives section links, as B here does. Neither item waits for the other.
  - `plans/follow-ups/confined-postcss-inputs.md`, the corrected item: its
    line 7 and line 30 cite the moved lines
    `docs/protocol/mokly-sidecar-postcss.md:75-98`.
  - [prepared-context-attempt-wording.md](./prepared-context-attempt-wording.md):
    it cites the "Prepared Contexts" rules by line, now at
    `docs/protocol/mokly-sidecar-postcss-preparation.md:94`
    ([Prepared Contexts](../../docs/protocol/mokly-sidecar-postcss-preparation.md#prepared-contexts):
    "Each attempt prepares a new context."), after they moved
    from `docs/protocol/mokly-sidecar-postcss.md`. A section link, as in
    option B here, would keep that citation correct when an edit moves the
    lines.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    a shared wider fix. Its option B lists the items that cite a changed
    line range of a protocol page, such as the moved lines of
    `confined-postcss-inputs.md`. It names this item as a previous example.
  - `plans/follow-ups/folder-evidence-line-pointers.md`: the same kind of
    fix. It re-anchors the line pointers that later changes moved in other
    open items.
  - [`merge-step-misses-moved-pointers.md`](https://github.com/mokly-ai/mokly/blob/949e2ccf992860633bd42a6c3be7f7c823b6733a/plans/follow-ups/merge-step-misses-moved-pointers.md), an item that this branch deleted on 2026-12-04 when Firna-AI/skills#115 added its option B to the `git-merge` skill: the same class.
    Its option C lists, after each merge commit, the lines that the merging
    branch changed and that name a file that the merge changed. It would not
    list the pointers here, because the edits that moved their lines did not
    write them.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md):
    the same class, moved line pointers in other items. Neither item waits
    for the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md):
    a weak link. Its **Previous examples** name this item as a case of moved
    line pointers. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md):
    the same cause, moved line pointers. It records other stale pointers of
    some of the items that this item names, so one branch can fix both.
    Neither item waits for the other.
- **Recommendation:** B. The item then follows the page by construction.
- **Action:** fix after merge, apply B, because the text is in another
  follow-up item, outside the diff that found it.
