# Three weight comments name the deleted inspector

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from the branch
  `calummoore/expandable-file-cards-in-comparison-ngb7`, review round 1,
  outside the scope of finding 4.
- **Location:**
  - `packages/ui/src/changes-panel/changes-panel.css:3-5`, the comment of the
    Changes tab's rules.
  - `packages/ui/src/change-stepper/change-stepper.css:4-5`, the comment of
    the change stepper's rules.
  - `packages/ui/src/compared-rail/compared-rail.css:68-69`, the comment of
    the rule of the Compared rail's line.
- **Reason:** The three comments are on `origin/main`, outside the diff of the
  branch whose review found them.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Two-class weight:** A selector with at least two classes, such as
    `.mbk-changes > .mbk-changes-section`. It beats a rule of one class and
    one element, such as `.folio-root p`.
- **Background:**
  - Each comment explains why its rules weigh at least two classes. The
    Changes tab's comment says: "The rules weigh at least two classes, so a
    container's rule for its headings, paragraphs and links, such as the
    inspector's, leaves the panel alone."
  - The stepper's comment names "a container's rule for its links, such as
    the inspector's". The rail's comment names "a container's rule for its
    paragraphs, such as the inspector's".
  - That container was the workspace inspector of
    `packages/ui/src/inspector/inspector.css`. Its rules
    `.mbk-inspector-content h3`, `.mbk-inspector-content p`, and
    `.mbk-inspector-content a` reached into its content. They set the size
    and the margins of its headings, the line height of its paragraphs, and
    the colour of its links.
  - Commit `6d4f4f6cf` of 2026-11-24, the Canvas redesign, deleted
    `packages/ui/src/inspector/`. The same commit added the three comments.
  - No sheet under `packages/ui/src` now holds a container rule for the
    headings, paragraphs, or links of the right panel.
  - Host pages can still hold such rules. Mokly Cloud loads its own sheets
    after the viewer's, at `packages/app/public/index.html:8-12`. Those sheets
    come from `docs/mockups/styles/` and hold rules such as `.folio-root p` at
    `docs/mockups/styles/product/shared.css:175`. So the two-class weight
    still has a reason.
- **Problem:** The three comments give a deleted container as the example of
  the rule that the weight guards against.
- **Impact if no action:** A reader looks for an inspector sheet that does not
  exist, and can take the weight for a leftover and lower it.
- **Root question:** How do the three comments give the true reason for the
  two-class weight?
- **Options:**
  - **A.** Reword the three comments. Replace "such as the inspector's" with
    an example that holds today, such as a host page's rule for the
    paragraphs or links of its root. Keep the two-class weight. Effort: Small.
- **Left out:**
  - Lower the rules to one class and delete the clause. A host container's
    rule, such as a paragraph rule of a host page's root, could then beat
    them, and A is better on every point.
  - Change nothing. It fails the goal, because each comment names a sheet
    that does not exist.
  - The item has one real approach, because the weight stays and only the
    words of its reason change.
- **Wider fix:** None. A search of the code comments for the name of a
  removed part would catch this class. The rule "Removals and renames" of the
  shared `git-commit` skill searches only `docs/`, `plans/`, and each
  `README.md`. A wider rule would change the shared skills, which live outside
  this repository.
- **Previous examples:** None found.
- **Related:**
  - [move-rules-miss-comments-and-pictures.md](./move-rules-miss-comments-and-pictures.md): the same class for a move. Its option B makes the shared rule cover the code comments of a move. Neither answer depends on the other.
  - `plans/follow-ups/evidence-type-in-package-sheet.md`: the same
    `changes-panel.css`. Its option C removes the type rules of the evidence
    below the comment that A rewords. Reword the comment with C, or after it.
  - `plans/follow-ups/unmarked-lists-lose-list-role.md`: the same
    `compared-rail.css`. Its option D deletes the marker declarations of the
    rail, and A rewords a comment of the same sheet. They do not conflict.
  - `plans/follow-ups/replaced-choices-stay-in-live-plan-text.md`: a weak
    link, a close class. It asks for a search by subject and old choice after
    a replaced decision, while these comments name a deleted container, which
    the existing removed-name search covers. Neither item waits for the other.
  - `plans/follow-ups/workspace-plan-edits-have-no-owner.md`: a weak link,
    the same section of the shared skills. Its option C changes "Removals and
    renames" of `skills/git-commit/SKILL.md`, the section that the **Wider
    fix** here names. Neither item waits for the other.
  - [deleted-path-references-have-no-report.md](./deleted-path-references-have-no-report.md):
    the same cause. The search scope of "Removals and renames" does not read
    code, as the **Wider fix** here says. Option B there makes
    `scripts/audit-deletions.sh` of the `git-commit` skill list each line of
    every tracked file that names a deleted or renamed path or its file name.
    The comments here name the inspector by neither, so that list would not
    hold them. Neither item waits for the other.
- **Recommendation:** A. It keeps the weight that host rules still need and
  gives each comment a true example.
- **Action:** fix after merge, apply A, because the three comments are outside
  the diff of the branch whose review found them.
