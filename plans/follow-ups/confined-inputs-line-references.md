# Confined-inputs item cites moved PostCSS lines

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-22, from round 4 of the review of the branch
  `calummoore/mokly-earlier-postcss-start-bdhv`, which listed it outside
  its scope.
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
  - Later changes to the PostCSS page moved its sections. Lines 75 to 98 now
    hold the "Prepared Contexts" rules, also on `main`.
  - The read evidence rules now sit under "Read Evidence" and "Incomplete
    Coverage" of the same page.
- **Problem:** The item points a reader to the wrong rules.
- **Impact if no action:** A reader who opens the cited lines finds rules
  about prepared contexts, not the coverage rule that the item depends on.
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
    the same page, cited by line at
    `docs/protocol/mokly-sidecar-postcss.md:114`. A section link, as in
    option B here, would keep that citation correct when an edit moves the
    lines.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    a shared wider fix. Its option B lists the items that cite a changed
    line range of a protocol page, such as the moved lines of
    `confined-postcss-inputs.md`. It names this item as a previous example.
  - [follow-up-pointers-anchor-on-symbols.md](./follow-up-pointers-anchor-on-symbols.md):
    the same class, an item that cites lines that a later change moved. Its
    option C anchors code places on symbols, the same kind of anchor as the
    section links of option B here.
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    the same class and the same fix, for line pointers into source files
    that later changes moved.
  - [serial-work-moved-pointers.md](./serial-work-moved-pointers.md): the
    same class and the same fix, for the line pointers whose targets the
    serial-work change, as narrowed on 2026-12-06, moves.
- **Recommendation:** B. The item then follows the page by construction.
- **Action:** fix after merge, apply B, because the text is in another
  follow-up item, outside the diff that found it.
